#!/usr/bin/env bash
# One command, whole ML pipeline: data -> checks -> features -> selection -> test -> export -> evaluation -> latency.
#
#   bash ml/run_pipeline.sh                                  # public data only
#   FEEDBACK=~/Downloads/petguide-feedback.json bash ml/run_pipeline.sh   # + your corrections from the app
#   SKIP_DOWNLOAD=1 bash ml/run_pipeline.sh                  # data already in ml/data/raw
#
# Needs Python 3.9+ (tested 3.9.6, macOS arm64 / MPS) and Node 18+ (latency check only).
# Expect roughly 1-2 h on an Apple-silicon laptop, most of it ViT-g/L feature extraction; the
# weights (~7 GB) download from Hugging Face on the first run.
#
# Which backbone ships where is a deployment decision (file size <95 MB, load time), made from the
# val/CV results in ml/reports/probe_*_selection.json and fixed below; nothing here reads the test split
# before `probe.py test` and evaluate.py, which only report.
set -euo pipefail
cd "$(dirname "$0")/.."
PY=ml/.venv/bin/python
[ -x "$PY" ] || { python3 -m venv ml/.venv && ml/.venv/bin/pip install -q -r ml/requirements.txt; }

BREEDS_BACKBONES="dinov2_vits14 dinov2_vitb14 dinov2_vitl14 clip_vitl14_336 dinov2_vitg14"
SKIN_BACKBONES="dinov2_vits14 dinov2_vitb14 dinov2_vitl14 clip_vitl14_336 dinov2_vitg14 dinov2_vitb14_448 dinov2_vitl14_448"
BREEDS_DEFAULT=dinov2_vits14   # public/models/breeds.*     (fast default)
BREEDS_HQ=dinov2_vitb14        # public/models/breeds_hq.*  (optional high-accuracy file)
SKIN_SHIP=dinov2_vitb14        # public/models/skin.*  (best CV among backbones that fit in 95 MB)

[ -n "${SKIP_DOWNLOAD:-}" ] || $PY ml/download_data.py
$PY ml/preprocess.py ${FEEDBACK:+--feedback "$FEEDBACK"}   # verifies ml/data_manifest.json first
$PY ml/check_data.py                                        # exits non-zero on any hard failure

# symptoms: compare on nested CV, then export both JSON models
$PY ml/compare_symptoms.py
$PY ml/train_symptoms.py

# images: frozen features -> linear head selected on val (breeds) / nested group CV (skin)
for b in $BREEDS_BACKBONES; do $PY ml/probe.py extract --task breeds --backbone "$b"; done
for b in $SKIN_BACKBONES; do $PY ml/probe.py extract --task skin --backbone "$b"; done
$PY ml/probe.py select --task breeds
$PY ml/probe.py select --task skin
$PY ml/skin_extra_data.py --backbone dinov2_vitl14

# selection is frozen; now the one pass over test
$PY ml/probe.py test --task breeds
$PY ml/probe.py test --task skin

$PY ml/probe.py export --task breeds --backbone $BREEDS_DEFAULT --out breeds --quantize int8
$PY ml/probe.py export --task breeds --backbone $BREEDS_HQ --out breeds_hq --quantize int4w
$PY ml/probe.py export --task skin --backbone $SKIN_SHIP --out skin --quantize int4w

# evaluate the exact files the browser loads (writes test metrics into each JSON)
$PY ml/evaluate.py --task breeds
$PY ml/evaluate.py --task breeds --model breeds_hq
$PY ml/evaluate.py --task skin
$PY ml/evaluate.py --task symptoms
$PY ml/evaluate.py --task symptoms --model symptoms_v2

OUT=ml/reports/latency.json node ml/bench_latency.mjs breeds breeds_hq skin
echo "pipeline done: see ml/reports/"
