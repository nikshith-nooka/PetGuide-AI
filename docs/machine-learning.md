# Machine learning

What each model is, how it was trained and scored, and its known weaknesses. [Back to the README](../README.md)

## AI map

| Feature | Kind | What actually runs | Online/offline | Result (linked to its report) |
|---|---|---|---|---|
| Emergency warning signs | Rules | Word list in `lib/symptomModel.ts`; any match forces *Emergency* | Offline | 92 of 92 emergency descriptions caught ([triage report](../ml/reports/triage_eval.md)) |
| Symptom urgency | Ours | char n-gram classifier trained in `ml/train_symptoms.py`, scored in TypeScript | Offline | 89.3% right urgency on 159 descriptions ([triage report](../ml/reports/triage_eval.md)) |
| Breed from a photo | Ours on a pretrained backbone | DINOv2 ViT-S/14 (pretrained) + a linear head we trained, int8 ONNX in onnxruntime-web | Offline after a one-time download | 94.6% vs 2.7% always-the-commonest ([breed report](../ml/reports/breeds.md), [metrics](../ml/metrics.json)) |
| Skin photo check | Ours on a pretrained backbone | DINOv2 + a head trained on a small public set | Offline after a one-time download | 72.9% on 48 photos vs 18.8% commonest ([skin report](../ml/reports/skin.md)) |
| Vet assistant | Retrieval | BM25 over `data/vetKnowledge.ts` | Offline | right note shown for 95.5% of 88 questions ([assistant report](../ml/reports/assistant_eval.md)) |
| Help with PetGuide | Retrieval | BM25 over `data/appHelp.ts` | Offline | 20/20 tuning questions, 9/10 held-out, 0/6 off-topic answered (`node scripts/eval_help.ts`, [questions](../ml/eval/help_questions.json)) |
| Gemini or any hosted model | Not used | Nothing is sent to an online AI service | n/a | n/a |

![PetGuide AI architecture: React screens, symptom and photo checks, IndexedDB, Cache Storage and the service worker run in the browser; Cloudflare Workers serves the static files and joins the split model files; map links open Google Maps or OpenStreetMap](architecture.svg)

*Everything inside the box runs in the browser. There is no server API: the only network traffic is same-origin static files and the vet finder's map links.*

![A skin photo check step by step: the photo is checked, the model is read from Cache Storage or downloaded once from Cloudflare, the check runs on the device, and the scan is saved in IndexedDB](photo-check.svg)

*A skin photo check. The default breed check works the same way, except that its 23 MB model is small enough to be served as one plain file.*

| Part | Where | What it does |
|---|---|---|
| UI | `App.tsx`, `components/` | React 19 + Vite + Tailwind. One component per screen; routing is the History API (`lib/routes.ts`, no router library) |
| Image models | `lib/imageModel.ts` | Fetches `<model>.json` and `<model>.onnx` once and runs them with onnxruntime-web (WASM) |
| Symptom triage | `lib/symptomModel.ts` | Fetches `symptoms_v2.json` (falls back to `symptoms.json`), scores text in plain TypeScript, keyword red flags force Emergency |
| Offline content | `lib/retrieval.ts`, `lib/nutrition.ts`, `data/` | BM25 search over built-in care notes; calorie and portion maths |
| Alerts engine | `lib/alerts.ts` | Pure functions over the records, run on every data change and once a minute |
| Local database | `lib/db.ts`, `lib/schema.ts` | IndexedDB via Dexie; validated, timestamped and audited writes (see below) |
| Service worker | `public/sw.js` | Production only. Cache-first for pages and files, network on a miss; saved photo models are served from their own cache |
| ML pipeline | `ml/` | Offline Python training; writes `public/models/`. Takes the feedback file exported from *Data and models* |

## Models are configured by their metadata

The app reads `public/models/breeds.json` (or `breeds_hq.json`) and `public/models/skin.json` and uses whatever they describe: class list, input size (`input: [1, 3, H, W]`, so 224 or 384 both work), normalisation `mean`/`std`, centre `crop` fraction and the `unsure_below` threshold. Tensor names come from the ONNX file. A retrained model can be dropped in without code changes.

How the models were trained and evaluated (datasets, splits, accuracy, confusion matrices, comparison with a hosted model) is in `ml/` and the reports in `ml/reports/`.

## Training and evaluation

All models are trained from public data with the scripts in `ml/`, and run in the browser. Every number
below was measured: selection used val (breeds) or nested group cross-validation (skin, symptoms), and each
test split was scored once, after the choice was frozen. The exported files were then scored as the browser
runs them (`ml/evaluate.py`).

| model file | what it is | size | test accuracy | WASM latency* |
|---|---|---|---|---|
| `breeds.onnx` (default) | DINOv2 ViT-S/14 + linear head, int8 | 23 MB | 0.946 (top-3 0.994), 3,669 images | 229 ms |
| `breeds_hq.onnx` (optional) | DINOv2 ViT-B/14 + linear head, 4-bit weights | 57 MB | 0.952 (top-3 0.997) | 899 ms |
| `skin.onnx` | DINOv2 ViT-B/14 + linear head, 4-bit weights | 56 MB | 0.729 on 48 photos; nested CV 0.642 +- 0.054 | 909 ms |
| `symptoms.json` | TF-IDF words + logistic regression | 255 kB | 0.797 (top-3 0.970), 300 sentences | plain TS |
| `symptoms_v2.json` | TF-IDF words + char n-grams + linear SVM | 1.45 MB | 0.833 (top-3 0.973) | plain TS |

\* Median of 20 runs with the app's own `onnxruntime-web` WASM build, single-threaded, desktop Apple
silicon (`node ml/bench_latency.mjs`). The previous EfficientNet-B0 breed model ran in 28 ms at 0.923 test
accuracy. The new default trades about 0.2 s per photo for +2.3 points. Phones will be slower.

**Oxford-IIIT Pet benchmark, published numbers vs ours.** Ours are linear probes on frozen features, test
mean per-class accuracy, fp32.

| model | setup | published | ours |
|---|---|---|---|
| ResNet-50 | fine-tuned (Kornblith et al. 2019, Table I.1) | 92.5 | - |
| EfficientNet-B4 / B6 | fine-tuned (Tan & Le 2019, Table 5) | 94.8 / 95.4 | - |
| ViT-B/16, ImageNet-21k | fine-tuned at 384 (Dosovitskiy et al. 2021, Table 5) | 94.4 | - |
| BiT-L (JFT-300M) | fine-tuned (Kolesnikov et al. 2020) | 96.6 | - |
| ViT-H/14 (JFT-300M) | fine-tuned (Dosovitskiy et al. 2021, Table 2) | 97.6 | - |
| CLIP ViT-L/14@336 | linear probe (Radford et al. 2021, Table 10) | 95.1 | 94.3 |
| DINOv2 ViT-S/14 | linear probe (Oquab et al. 2023, Table 8) | 95.1 | 94.6 |
| DINOv2 ViT-B/14 | linear probe | 96.2 | 95.7 |
| DINOv2 ViT-L/14 | linear probe | 96.6 | 95.9 |
| DINOv2 ViT-g/14 | linear probe | 96.7 | 96.3 |

- Our probes are 0.4 to 0.8 points below the published probes for the same backbones. They are above the
  published fine-tuned ResNet, EfficientNet and ViT-B/16 (IN-21k) results.
- They do not reach the JFT-pretrained ViT-H, ViT-L or BiT-L models, which are not publicly available.
- Metric definitions differ slightly between papers (top-1 vs mean per-class); Pets is close to balanced, so
  the two differ by under 0.1 point for our models.
- Details are in [`ml/model_cards/`](../ml/model_cards), and the datasets, licences and provenance in
  [`ml/DATASETS.md`](../ml/DATASETS.md) and [`LICENSE-DATA.md`](../LICENSE-DATA.md).

**Symptom checker and vet assistant, measured** (`npm run eval`; sets in `ml/eval/`, written by hand, not real
owners). Details and the caveats in [`ml/reports/triage_eval.md`](../ml/reports/triage_eval.md) and
[`ml/reports/assistant_eval.md`](../ml/reports/assistant_eval.md).

| | before | after |
|---|---|---|
| Red-flag recall, 92 emergency descriptions | 47.8% | **100%** (a held-back set scored 75% before its misses were fixed) |
| Negation set, 41 descriptions ("not breathing" vs "not vomiting"): red-flag recall | 85.7% | **100%** |
| Negation set: urgency accuracy / over-triage | 46.3% / 46.3% | **78.0% / 22.0%** (75.6% before the torn-nail rule) |
| Urgency accuracy, 159 descriptions | 59.1% | **89.3%** |
| Over-triage / under-triage | 6.3% / 34.6% | 6.3% / **4.4%** |
| Vet assistant top-1 / top-3, 88 questions | 89.8% / 94.3% | **95.5% / 100%** |
| Vet assistant answers that show a right note | 86.4% | **95.5%** |

`npm test` fails if any emergency description in the set stops escalating.

**In the browser** ([`ml/reports/browser_perf.md`](../ml/reports/browser_perf.md)): the scanners start loading the
model when a photo is picked, so the first result after pressing the button took 241 ms instead of 551 ms (breeds)
and 719 ms instead of 1,135 ms (skin) locally; warm runs are about 0.2 s and 0.8 s. The entry bundle went from
629 kB to 478 kB (201 to 153 kB gzip), and home is usable in about 590 ms instead of 650 ms with 4x CPU and Fast 4G
throttling.

**Pipeline** (`bash ml/run_pipeline.sh` runs all of it; needs Python and the dataset downloads, not re-run in the December 2026 audit):

1. `download_data.py` downloads the datasets at pinned Hugging Face commits.
2. `preprocess.py` verifies every raw file against `ml/data_manifest.json` (SHA-256), cleans the data and
   makes leak-free splits.
3. `check_data.py` checks for corrupt images, label problems, class balance, exact and pHash
   near-duplicates across splits, and group leakage. It fails on hard errors.
4. `compare_symptoms.py` and `train_symptoms.py` build the text models.
5. `probe.py extract | select | test | export` builds the image models: frozen-feature extraction, selection
   on val/CV, one test pass, then ONNX export with PyTorch parity and quantised-accuracy checks.
6. `evaluate.py` scores the shipped files. `bench_latency.mjs` measures latency.

Seeds are fixed and package versions are pinned in `ml/requirements.txt`. Each selection, test and export
writes its config and metrics to `ml/reports/runs/`.

**Retraining with your corrections.**

1. In the app, open *Data and models* and export your confirmed and corrected labels
   (`petguide-feedback.json`).
2. Run `FEEDBACK=path/to/petguide-feedback.json SKIP_DOWNLOAD=1 bash ml/run_pipeline.sh`.
3. Feedback items are added to the training split only, so test numbers stay comparable between retrains.
   Labels outside a model's classes (a rabbit, say) are skipped and counted in `ml/reports/data_report.md`.
4. Review the new reports. If you are happy with them, commit `public/models/`.

**Known weaknesses.**

- The skin data is small: 249 photos after removing 137 multispectral frames that leaked across splits, and
  its 48-photo test set swings by 2 points per photo.
- The skin model's perfect "Healthy" recall probably reflects whole-dog photos vs close-ups.
- The symptom text is LLM-generated.
- The symptom model always picks one of its five areas, even for text that isn't about a pet; low scores are labelled
  unclear.
- Emergency detection is a word list (see [Measured, not claimed](../README.md#results)).
- Oxford-IIIT Pet's official split has 21 test/train near-duplicate pairs.
