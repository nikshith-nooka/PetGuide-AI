"""Head-to-head: the original Gemini features vs the offline models, on the same held-out test inputs.

    python ml/compare_gemini.py            # needs GEMINI_API_KEY in the environment or in ml/.env (gitignored)
    python ml/compare_gemini.py --rpm 8    # Gemini requests per minute (free tier is low)

Inputs (fixed seed, all from the *test* splits): 3 breed photos per class (111), every skin test photo,
20 symptom sentences per condition (100). Gemini is called over plain REST with the ORIGINAL prompts and
responseSchemas from the app before the offline rewrite (git 22597a5). Raw responses are cached in
ml/data/gemini_cache/, so reruns are free and repeatable. The offline side runs the shipped ONNX models
(same preprocessing as the browser) and the TS producers via scripts/offline_predict.ts.

Writes ml/reports/gemini_vs_offline.{json,md}.
"""
import argparse
import base64
import hashlib
import json
import os
import re
import statistics
import subprocess
import sys
import time
import urllib.error
import urllib.request
from collections import Counter
from pathlib import Path

import numpy as np
import pandas as pd

ML = Path(__file__).parent
ROOT = ML.parent
CACHE = ML / "data" / "gemini_cache"
REPORTS = ML / "reports"
MODEL = "gemini-2.5-flash"
URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
SEED = 0
URGENCY = ["Home Care", "Vet Visit Soon", "Emergency"]
# The comparison has no real pet profile; this neutral one fills the original prompt templates.
PET = {"name": "Buddy", "age": "unknown", "breed": "pet"}

# ---------------------------------------------------------------- original prompts + schemas (git 22597a5)
S, A, O = "STRING", "ARRAY", "OBJECT"

BREED_PROMPT = "Analyze the image of this pet. Based on its likely breed, provide a detailed analysis. The user will name their pet later. Your response must adhere to the provided JSON schema."
BREED_SCHEMA = {"type": O, "properties": {
    "breed": {"type": S, "description": "The most likely breed of the pet in the image."},
    "estimatedAgeSpan": {"type": S, "description": "The typical age span for this breed (e.g., '10-15 years')."},
    "commonEatingHabits": {"type": S, "description": "A brief summary of common eating habits for this breed."},
    "idealLivingConditions": {"type": S, "description": "A brief summary of ideal living conditions for this breed (e.g., 'active family, needs a yard')."},
    "possibleDiseases": {"type": A, "items": {"type": S}, "description": "A list of common health issues or diseases this breed is prone to."},
    "suggestedFoodItems": {"type": A, "items": {"type": S}, "description": "A list of suggested types of food or ingredients beneficial for this breed."},
}, "required": ["breed", "estimatedAgeSpan", "commonEatingHabits", "idealLivingConditions", "possibleDiseases", "suggestedFoodItems"]}


def symptom_prompt(text):
    return f"""
        A pet owner is concerned about their pet. Here is the pet's profile and the owner's description of the symptoms.

        Pet Profile:
        - Name: {PET['name']}
        - Age: {PET['age']}
        - Breed: {PET['breed']}

        Symptoms described by owner:
        "{text}"

        Analyze the symptoms and provide a preliminary assessment. You are an AI assistant and not a veterinarian. Your advice is not a substitute for professional medical care. Ensure your response adheres to the provided JSON schema.
      """


SYMPTOM_SCHEMA = {"type": O, "properties": {
    "possibleIssues": {"type": A, "description": "A list of 2-3 possible general issues based on the symptoms (e.g., 'Upset stomach', 'Minor skin irritation').", "items": {"type": S}},
    "urgencyLevel": {"type": S, "description": "Classify the urgency. Must be one of: 'Home Care', 'Vet Visit Soon', or 'Emergency'.", "enum": URGENCY},
    "recommendations": {"type": S, "description": "Provide a few simple, safe, and clear recommendations. For 'Home Care', suggest monitoring, providing water, etc. For higher urgencies, the primary recommendation must be to see a vet."},
    "detailedExplanation": {"type": S, "description": "Provide a concise, easy-to-understand explanation of why these issues might be occurring, what the urgency level means, and what to watch out for."},
    "disclaimer": {"type": S, "description": "Provide a standard disclaimer: 'This is an AI analysis and not a substitute for professional veterinary advice. Please consult a licensed veterinarian for any health concerns.'"},
}, "required": ["possibleIssues", "urgencyLevel", "recommendations", "detailedExplanation", "disclaimer"]}

WOUND_PROMPT = (f"Analyze the provided image showing a skin condition on a {PET['breed']} named {PET['name']}. Identify the likely issue, assess its urgency, "
                "and provide simple care advice and symptoms to monitor. You are an AI assistant, not a vet. Your response must be in the specified JSON format.")
WOUND_SCHEMA = {"type": O, "properties": {
    "issueType": {"type": S, "description": "A likely name for the issue (e.g., 'Minor Abrasion', 'Possible Allergic Dermatitis', 'Insect Bite')."},
    "urgencyLevel": {"type": S, "enum": URGENCY, "description": "Urgency classification."},
    "careRecommendations": {"type": S, "description": "Simple, safe, at-home care advice. For serious issues, this must primarily state to see a vet."},
    "thingsToWatchFor": {"type": A, "items": {"type": S}, "description": "A list of 2-3 symptoms that would indicate the issue is worsening."},
    "disclaimer": {"type": S, "description": "Standard AI disclaimer about not being a substitute for professional veterinary advice."},
}, "required": ["issueType", "urgencyLevel", "careRecommendations", "thingsToWatchFor", "disclaimer"]}

# ---------------------------------------------------------------- mapping free text onto our labels
BREED_ALIASES = {
    "american_pit_bull_terrier": ["american pit bull terrier", "american pitbull terrier", "pit bull terrier", "pit bull", "pitbull"],
    "german_shorthaired": ["german shorthaired pointer", "german short haired pointer", "german shorthaired"],
    "english_cocker_spaniel": ["english cocker spaniel", "cocker spaniel"],
    "great_pyrenees": ["great pyrenees", "pyrenean mountain dog"],
    "wheaten_terrier": ["soft coated wheaten terrier", "wheaten terrier", "wheaten"],
    "saint_bernard": ["saint bernard", "st bernard"],
    "miniature_pinscher": ["miniature pinscher", "min pin"],
    "yorkshire_terrier": ["yorkshire terrier", "yorkie"],
    "staffordshire_bull_terrier": ["staffordshire bull terrier", "staffy", "staffie"],
    "scottish_terrier": ["scottish terrier", "scottie"],
    "newfoundland": ["newfoundland", "newfie"],
    "shiba_inu": ["shiba inu", "shiba"],
    "sphynx": ["sphynx", "sphinx"],
    "basset_hound": ["basset hound", "basset"],
}
# Not mapped on purpose (different breeds, counted wrong): American Staffordshire Terrier, English Bulldog, Himalayan, ...

SKIN_KEYS = {
    "Fungal_infections": r"fung|ringworm|dermatophyt|yeast|malassezia",
    "Bacterial_dermatosis": r"bacteri|pyoderma|impetigo|folliculitis|abscess|staph",
    "Hypersensitivity_allergic_dermatosis": r"allerg|hypersens|atopic|hot ?spot|hives|urticaria|contact dermatitis|eczema",
    "Healthy": r"healthy|normal skin|no (visible |apparent |obvious |significant )?(skin )?(issue|problem|abnormalit|lesion|condition)",
}
SYMPTOM_KEYS = {
    "Ear Infections": r"\bear|otitis",
    "Parasites": r"parasit|flea|tick|worm|mite|giardia|mange|coccidi",
    "Digestive Issues": r"gastro|digest|stomach|vomit|diarrh|intestin|colitis|pancrea|dietary indiscretion|bowel|constipat|\bgi\b",
    "Mobility Problems": r"arthrit|joint|mobility|limp|lame|musc|ligament|cruciate|\bhip|dysplasia|sprain|strain|orthop|spinal|\bdisc|back pain|injur",
    "Skin Irritations": r"skin|derm|itch|rash|allerg|hot ?spot|irritat|pruritus",
}


def norm(s):
    return re.sub(r"[^a-z ]+", " ", s.lower().replace("-", " ").replace(".", "")).strip()


def map_breed(text, classes):
    t = f" {norm(text)} "
    best, best_len = None, 0
    for c in classes:
        for alias in BREED_ALIASES.get(c, []) + [c.replace("_", " ")]:
            if f" {alias} " in t and len(alias) > best_len:
                best, best_len = c, len(alias)
    return best


def map_by_keywords(text, keys):
    """Label whose keyword appears earliest in the text (so 'bacterial or fungal' -> bacterial)."""
    hits = [(m.start(), lab) for lab, pat in keys.items() for m in [re.search(pat, text.lower())] if m]
    return min(hits)[1] if hits else None


def map_symptom(issues):
    for issue in issues:
        lab = map_by_keywords(issue, SYMPTOM_KEYS)
        if lab:
            return lab
    return None


def valid(obj, schema):
    if not isinstance(obj, dict):
        return False
    for k in schema["required"]:
        spec = schema["properties"][k]
        v = obj.get(k)
        if spec["type"] == S and not isinstance(v, str):
            return False
        if spec["type"] == A and not (isinstance(v, list) and all(isinstance(x, str) for x in v)):
            return False
        if "enum" in spec and v not in spec["enum"]:
            return False
    return True


# ---------------------------------------------------------------- Gemini over REST with cache + retry
def api_key():
    if os.environ.get("GEMINI_API_KEY"):
        return os.environ["GEMINI_API_KEY"].strip()
    env = ML / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            if line.strip().startswith("GEMINI_API_KEY="):
                return line.split("=", 1)[1].strip().strip("'\"") or None
    return None


class Gemini:
    def __init__(self, key, rpm):
        self.key, self.gap, self.last = key, 60.0 / rpm, 0.0

    def call(self, parts, schema):
        body = {"contents": [{"parts": parts}], "generationConfig": {"responseMimeType": "application/json", "responseSchema": schema}}
        raw = json.dumps(body, sort_keys=True).encode()
        path = CACHE / f"{hashlib.sha256(MODEL.encode() + raw).hexdigest()[:24]}.json"
        if path.exists():
            return json.loads(path.read_text())
        for attempt in range(6):
            time.sleep(max(0.0, self.gap - (time.time() - self.last)))
            self.last = time.time()
            req = urllib.request.Request(URL, data=raw, headers={"Content-Type": "application/json", "x-goog-api-key": self.key})
            t0 = time.time()
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    resp = json.loads(r.read())
                rec = {"latency_s": time.time() - t0, "response": resp}
                CACHE.mkdir(parents=True, exist_ok=True)
                path.write_text(json.dumps(rec))
                return rec
            except urllib.error.HTTPError as e:
                if e.code in (429, 500, 502, 503, 504) and attempt < 5:
                    wait = min(120, 10 * 2 ** attempt)
                    print(f"  HTTP {e.code}, retrying in {wait}s", file=sys.stderr)
                    time.sleep(wait)
                    continue
                return {"latency_s": time.time() - t0, "error": f"HTTP {e.code}: {e.read()[:300].decode(errors='ignore')}"}
            except Exception as e:  # network errors: record, don't crash the whole run
                if attempt < 5:
                    time.sleep(10)
                    continue
                return {"latency_s": time.time() - t0, "error": repr(e)}


def parse(rec):
    """-> (parsed object or None, tokens)"""
    resp = rec.get("response") or {}
    tokens = (resp.get("usageMetadata") or {}).get("totalTokenCount", 0)
    try:
        text = resp["candidates"][0]["content"]["parts"][0]["text"].strip()
        text = re.sub(r"^```json\n?|```$", "", text)
        return json.loads(text), tokens
    except Exception:
        return None, tokens


def image_part(path):
    return {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode((ML / path).read_bytes()).decode()}}


# ---------------------------------------------------------------- offline side
def onnx_predictions(task, df):
    import onnxruntime as ort
    from probe import load_image  # preprocessing from the model JSON, as lib/imageModel.ts does
    meta = json.loads((ROOT / "public" / "models" / f"{task}.json").read_text())
    sess = ort.InferenceSession(str(ROOT / "public" / "models" / f"{task}.onnx"), providers=["CPUExecutionProvider"])
    out, times = [], []
    for p in df.path:
        x = load_image(p, meta["input"][2], meta["mean"], meta["std"]).numpy()[None]
        t0 = time.time()
        z = sess.run(None, {"input": x})[0][0]
        times.append(time.time() - t0)
        e = np.exp(z - z.max())
        prob = e / e.sum()
        out.append(sorted(({"label": c, "prob": float(q)} for c, q in zip(meta["classes"], prob)), key=lambda d: -d["prob"]))
    return meta, out, times


def summary(rows, truth_key="truth"):
    n = len(rows)
    acc = lambda k: round(sum(r[k] == r[truth_key] for r in rows) / n, 4)
    return {
        "n": n,
        "gemini_accuracy": acc("gemini_label"), "offline_accuracy": acc("offline_label"),
        "agreement": round(sum(r["gemini_label"] == r["offline_label"] for r in rows) / n, 4),
        "gemini_unmappable": sum(r["gemini_label"] is None for r in rows),
        "gemini_schema_valid": round(sum(r["gemini_valid"] for r in rows) / n, 4),
        "offline_schema_valid": round(sum(r["offline_valid"] for r in rows) / n, 4),
        "gemini_errors": sum(r["gemini_error"] is not None for r in rows),
        "gemini_median_latency_s": round(statistics.median(r["gemini_latency_s"] for r in rows), 3),
        "offline_median_latency_s": round(statistics.median(r["offline_latency_s"] for r in rows), 5),
        "gemini_total_tokens": sum(r["gemini_tokens"] for r in rows),
    }


def urgency_stats(rows):
    g = Counter(r["gemini_urgency"] for r in rows)
    o = Counter(r["offline_urgency"] for r in rows)
    return {"gemini": {u: g[u] for u in URGENCY + [None] if g[u]}, "offline": {u: o[u] for u in URGENCY if o[u]},
            "agreement": round(sum(r["gemini_urgency"] == r["offline_urgency"] for r in rows) / len(rows), 4)}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--rpm", type=float, default=8)
    args = ap.parse_args()
    key = api_key()
    if not key:
        print("No Gemini API key found (set GEMINI_API_KEY or add it to ml/.env). Nothing was compared; no numbers written.")
        sys.exit(0)
    gem = Gemini(key, args.rpm)
    P = ML / "data" / "processed"

    breeds = pd.read_csv(P / "breeds" / "test.csv").groupby("label", group_keys=False).apply(lambda g: g.sample(3, random_state=SEED)).reset_index(drop=True)
    skin = pd.read_csv(P / "skin" / "test.csv")
    symp = pd.read_csv(P / "symptoms" / "test.csv").groupby("label", group_keys=False).apply(lambda g: g.sample(20, random_state=SEED)).reset_index(drop=True)

    breed_meta, breed_preds, breed_t = onnx_predictions("breeds", breeds)
    skin_meta, skin_preds, skin_t = onnx_predictions("skin", skin)
    payload = {"symptoms": [{"id": str(i), "text": t} for i, t in enumerate(symp.text)],
               "breeds": [{"id": str(i), "predictions": p} for i, p in enumerate(breed_preds)],
               "skin": [{"id": str(i), "predictions": p} for i, p in enumerate(skin_preds)],
               "skinUnsureBelow": skin_meta["unsure_below"]}
    off = json.loads(subprocess.run(["node", str(ROOT / "scripts" / "offline_predict.ts")], input=json.dumps(payload),
                                    capture_output=True, text=True, check=True, cwd=ROOT).stdout)

    report = {"model": MODEL, "seed": SEED, "pet_profile_used_in_prompts": PET, "features": {}}
    total = len(breeds) + len(skin) + len(symp)
    done = 0

    def progress():
        global done
        done += 1
        if done % 10 == 0:
            print(f"  {done}/{total} Gemini calls (cached or live)", file=sys.stderr)

    # --- breeds
    rows = []
    for i, r in breeds.iterrows():
        rec = gem.call([image_part(r.path), {"text": BREED_PROMPT}], BREED_SCHEMA)
        progress()
        obj, tok = parse(rec)
        g_txt = obj.get("breed", "") if isinstance(obj, dict) else ""
        o = off["breeds"][i]["result"]
        rows.append({"input": r.path, "truth": r.label, "gemini_text": g_txt, "gemini_label": map_breed(g_txt, breed_meta["classes"]) if g_txt else None,
                     "offline_text": o["breed"], "offline_label": breed_preds[i][0]["label"], "offline_conf": round(breed_preds[i][0]["prob"], 3),
                     "gemini_valid": valid(obj, BREED_SCHEMA), "offline_valid": valid(o, BREED_SCHEMA), "gemini_error": rec.get("error"),
                     "gemini_latency_s": rec["latency_s"], "offline_latency_s": breed_t[i], "gemini_tokens": tok})
    report["features"]["breed"] = {"summary": summary(rows), "rows": rows,
                                   "gemini_unmapped_answers": sorted({r["gemini_text"] for r in rows if r["gemini_label"] is None})}

    # --- skin
    rows = []
    for i, r in skin.iterrows():
        rec = gem.call([image_part(r.path), {"text": WOUND_PROMPT}], WOUND_SCHEMA)
        progress()
        obj, tok = parse(rec)
        g_txt = obj.get("issueType", "") if isinstance(obj, dict) else ""
        o = off["skin"][i]["result"]
        rows.append({"input": r.path, "truth": r.label, "gemini_text": g_txt, "gemini_label": map_by_keywords(g_txt, SKIN_KEYS) if g_txt else None,
                     "offline_text": o["issueType"], "offline_label": skin_preds[i][0]["label"],
                     "gemini_urgency": obj.get("urgencyLevel") if isinstance(obj, dict) else None, "offline_urgency": o["urgencyLevel"],
                     "gemini_valid": valid(obj, WOUND_SCHEMA), "offline_valid": valid(o, WOUND_SCHEMA), "gemini_error": rec.get("error"),
                     "gemini_latency_s": rec["latency_s"], "offline_latency_s": skin_t[i], "gemini_tokens": tok})
    report["features"]["skin"] = {"summary": summary(rows), "urgency": urgency_stats(rows), "rows": rows, "keyword_map": SKIN_KEYS,
                                  "gemini_unmapped_answers": sorted({r["gemini_text"] for r in rows if r["gemini_label"] is None})}

    # --- symptoms
    rows = []
    for i, r in symp.iterrows():
        rec = gem.call([{"text": symptom_prompt(r.text)}], SYMPTOM_SCHEMA)
        progress()
        obj, tok = parse(rec)
        g_issues = obj.get("possibleIssues", []) if isinstance(obj, dict) else []
        o = off["symptoms"][i]
        rows.append({"input": r.text, "truth": r.label, "gemini_text": "; ".join(g_issues), "gemini_label": map_symptom(g_issues),
                     "offline_text": "; ".join(o["result"]["possibleIssues"]), "offline_label": map_symptom(o["result"]["possibleIssues"]),
                     "gemini_urgency": obj.get("urgencyLevel") if isinstance(obj, dict) else None, "offline_urgency": o["result"]["urgencyLevel"],
                     "gemini_valid": valid(obj, SYMPTOM_SCHEMA), "offline_valid": valid(o["result"], SYMPTOM_SCHEMA), "gemini_error": rec.get("error"),
                     "gemini_latency_s": rec["latency_s"], "offline_latency_s": o["ms"] / 1000, "gemini_tokens": tok})
    report["features"]["symptoms"] = {"summary": summary(rows), "urgency": urgency_stats(rows), "rows": rows, "keyword_map": SYMPTOM_KEYS,
                                      "gemini_unmapped_answers": sorted({r["gemini_text"] for r in rows if r["gemini_label"] is None})}

    REPORTS.mkdir(exist_ok=True)
    (REPORTS / "gemini_vs_offline.json").write_text(json.dumps(report, indent=1))

    # --- markdown
    md = [f"# Gemini ({MODEL}) vs offline models\n\nSame held-out test inputs for both (seed {SEED}). Gemini got the original prompts and "
          f"responseSchemas from the pre-offline app; the prompt's pet profile was filled with {PET}. "
          "Gemini's free-text answers are mapped onto our label sets with the alias/keyword tables in `ml/compare_gemini.py`; "
          "answers that don't map count as wrong and are listed below.\n\n"
          "Offline latency is onnxruntime on CPU in Python for images (browser WASM is slower) and the TS producer under node for text. "
          "Gemini latency is one network round trip per request. Gemini needs network + an API key and is billed per token; offline costs nothing per call.\n\n",
          "| feature | n | Gemini acc | offline acc | agreement | Gemini unmappable | schema valid (G / off) | median latency (G / off) | Gemini tokens |\n|---|---|---|---|---|---|---|---|---|\n"]
    for name, f in report["features"].items():
        s = f["summary"]
        md.append(f"| {name} | {s['n']} | {s['gemini_accuracy']:.3f} | {s['offline_accuracy']:.3f} | {s['agreement']:.3f} | {s['gemini_unmappable']} | "
                  f"{s['gemini_schema_valid']:.2f} / {s['offline_schema_valid']:.2f} | {s['gemini_median_latency_s']:.2f}s / {s['offline_median_latency_s'] * 1000:.1f}ms | {s['gemini_total_tokens']} |\n")
    for name in ("skin", "symptoms"):
        u = report["features"][name]["urgency"]
        md.append(f"\n**{name} urgency** - Gemini: {u['gemini']}; offline: {u['offline']}; agreement {u['agreement']:.3f}\n")
    for name, f in report["features"].items():
        if f["summary"]["gemini_errors"]:
            md.append(f"\n{name}: {f['summary']['gemini_errors']} Gemini requests failed (counted as wrong/invalid).\n")
        md.append(f"\n## {name}: Gemini answers that could not be mapped ({len(f['gemini_unmapped_answers'])})\n\n")
        md.extend(f"- {a or '(empty / failed)'}\n" for a in f["gemini_unmapped_answers"][:60])
        dis = [r for r in f["rows"] if r["gemini_label"] != r["offline_label"]]
        md.append(f"\n## {name}: disagreements ({len(dis)} of {len(f['rows'])})\n\n| input | truth | Gemini | offline |\n|---|---|---|---|\n")
        for r in dis[:80]:
            inp = r["input"] if name == "symptoms" else Path(r["input"]).name
            cell = lambda txt, lab: f"{str(txt)[:90].replace('|', '/')} -> **{lab}**{' ✓' if lab == r['truth'] else ''}"
            md.append(f"| {str(inp)[:100].replace('|', '/')} | {r['truth']} | {cell(r['gemini_text'], r['gemini_label'])} | {cell(r['offline_text'], r['offline_label'])} |\n")
    (REPORTS / "gemini_vs_offline.md").write_text("".join(md))
    print("".join(md[:3]))
