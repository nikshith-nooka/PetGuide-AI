"""Step 4 - evaluate the *shipped* model files on the held-out test split.

    python ml/evaluate.py --task breeds            # runs public/models/breeds.onnx with onnxruntime
    python ml/evaluate.py --task skin
    python ml/evaluate.py --task symptoms          # runs public/models/symptoms.json re-implemented in numpy
    python ml/evaluate.py --task symptoms --model symptoms_v2   # word + char n-gram SVM
    python ml/evaluate.py --task breeds --model breeds_hq   # the optional high-accuracy file
    python ml/evaluate.py --task breeds --name breeds_mobilenet_v3_large   # label a candidate's report

Evaluating the exported artifacts (not the PyTorch/sklearn objects) means the numbers describe what the
browser actually runs. Writes ml/reports/<name>.json and ml/reports/<name>.md.
"""
import argparse
import json
import re
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image
from sklearn.metrics import classification_report, confusion_matrix

ML = Path(__file__).parent
MODELS = ML.parent / "public" / "models"
REPORTS = ML / "reports"


def softmax(z):
    z = z - z.max(1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(1, keepdims=True)


def image_probs(model, test):
    """Preprocessing comes from the model's JSON (input size, crop, mean, std), exactly as lib/imageModel.ts reads it."""
    import onnxruntime as ort
    from probe import load_image
    meta = json.loads((MODELS / f"{model}.json").read_text())
    sess = ort.InferenceSession(str(MODELS / f"{model}.onnx"), providers=["CPUExecutionProvider"])
    size = meta["input"][2]
    assert meta["crop"] == 0.875, "load_image assumes the 0.875 centre crop"
    logits = []
    for i in range(0, len(test), 32):
        x = np.stack([load_image(p, size, meta["mean"], meta["std"]).numpy() for p in test.path[i:i + 32]])
        logits.append(sess.run(None, {"input": x})[0])
    return meta, softmax(np.concatenate(logits))


def word_grams(text):
    """lib/symptomModel.ts tokenize(): scikit-learn's (?u)\\b\\w\\w+\\b on lower-cased text, plus bigrams."""
    toks = re.findall(r"(?u)\b\w\w+\b", text.lower())
    return toks + [f"{a} {c}" for a, c in zip(toks, toks[1:])]


def char_wb_ngrams(text, lo=2, hi=5):
    """scikit-learn analyzer='char_wb': collapse runs of whitespace, split on whitespace, pad each word with one
    space each side, emit its n-grams for n in [lo, hi]; a word shorter than n yields itself once."""
    out = []
    for w in re.sub(r"\s\s+", " ", text.lower()).split():
        w = f" {w} "
        for n in range(lo, hi + 1):
            if len(w) <= n:
                out.append(w)
                break
            out.extend(w[i:i + n] for i in range(len(w) - n + 1))
    return out


def tfidf(grams, vocab, idf):
    x = np.zeros(len(idf))
    for g in grams:
        j = vocab.get(g)
        if j is not None:
            x[j] += 1
    x = np.where(x > 0, 1 + np.log(np.maximum(x, 1)), 0) * idf
    n = np.linalg.norm(x)
    return x / n if n else x


def text_scores(m, texts):
    """Raw class scores, the same maths as lib/symptomModel.ts (v1) / what the app needs for v2."""
    if m["type"] == "tfidf-logreg":
        idf, coef = np.array(m["idf"]), np.array(m["coef"])
        X = np.array([tfidf(word_grams(t), m["vocab"], idf) for t in texts])
        return X @ coef.T + np.array(m["intercept"])
    wi, ci = np.array(m["word"]["idf"]), np.array(m["char"]["idf"])
    lo, hi = m["char"]["ngram_range"]
    Xw = np.array([tfidf(word_grams(t), m["word"]["vocab"], wi) for t in texts])
    Xc = np.array([tfidf(char_wb_ngrams(t, lo, hi), m["char"]["vocab"], ci) for t in texts])
    return Xw @ np.array(m["coef_word"]).T + Xc @ np.array(m["coef_char"]).T + np.array(m["intercept"])


def text_probs(model, test):
    m = json.loads((MODELS / f"{model}.json").read_text())
    return m, softmax(text_scores(m, test.text) / m.get("temperature", 1.0))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", choices=["breeds", "skin", "symptoms"], required=True)
    ap.add_argument("--model", help="model file stem in public/models (default: the task), e.g. breeds_hq")
    ap.add_argument("--name", help="report name (default: the model)")
    args = ap.parse_args()
    model = args.model or args.task
    name = args.name or model
    test = pd.read_csv(ML / "data" / "processed" / args.task / "test.csv")
    meta, P = text_probs(model, test) if args.task == "symptoms" else image_probs(model, test)
    classes = meta["classes"]
    y = np.array([classes.index(c) for c in test.label])
    pred = P.argmax(1)
    conf = P.max(1)
    top3 = (np.argsort(-P, 1)[:, :3] == y[:, None]).any(1).mean()
    rep = classification_report(y, pred, labels=range(len(classes)), target_names=classes, output_dict=True, zero_division=0)

    res = {
        "name": name, "task": args.task, "model": meta.get("arch", meta.get("type")),
        "quantized": meta.get("quantized", False), "n_test": int(len(test)),
        "accuracy": round(float((pred == y).mean()), 4), "top3_accuracy": round(float(top3), 4),
        "macro_f1": round(rep["macro avg"]["f1-score"], 4),
        "per_class": {c: {k: round(rep[c][k], 4) for k in ("precision", "recall", "f1-score", "support")} for c in classes},
        "confusion_matrix": {"labels": classes, "rows_true_cols_pred": confusion_matrix(y, pred, labels=range(len(classes))).tolist()},
    }
    if "unsure_below" in meta:
        t = meta["unsure_below"]
        keep = conf >= t
        res["unsure_threshold"] = {"threshold": t, "coverage": round(float(keep.mean()), 4),
                                   "accuracy_when_confident": round(float((pred[keep] == y[keep]).mean()), 4) if keep.any() else None}
    if "record_type" in test:
        res["accuracy_by_record_type"] = {k: round(float((pred[m] == y[m]).mean()), 4)
                                          for k, m in ((k, (test.record_type == k).values) for k in test.record_type.unique())}

    if name == model:  # a shipped model: record its test score next to it so the app can show it
        meta_path = MODELS / f"{model}.json"
        shipped = json.loads(meta_path.read_text())
        shipped["test_accuracy"] = res["accuracy"]
        # the Data & Model screen draws these; keep them small (no per-example data)
        shipped["test"] = {k: res[k] for k in ("n_test", "accuracy", "top3_accuracy", "macro_f1", "confusion_matrix")}
        shipped["test"]["recall"] = {c: r["recall"] for c, r in res["per_class"].items()}
        meta_path.write_text(json.dumps(shipped, indent=1) if args.task != "symptoms" else json.dumps(shipped, separators=(",", ":")))
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / f"{name}.json").write_text(json.dumps(res, indent=1))
    md = [f"# {name}\n\nModel: `{res['model']}`{' (' + str(res['quantized']) + ')' if res['quantized'] else ''}; test examples: {res['n_test']}\n\n",
          f"| metric | value |\n|---|---|\n| accuracy | {res['accuracy']:.3f} |\n| top-3 accuracy | {res['top3_accuracy']:.3f} |\n| macro F1 | {res['macro_f1']:.3f} |\n"]
    if "unsure_threshold" in res:
        u = res["unsure_threshold"]
        md.append(f"| answered (top-1 prob >= {u['threshold']}) | {u['coverage']:.1%} |\n| accuracy when answered | {u['accuracy_when_confident']:.3f} |\n")
    for k, v in res.get("accuracy_by_record_type", {}).items():
        md.append(f"| accuracy on {k} | {v:.3f} |\n")
    md.append("\n| class | precision | recall | F1 | n |\n|---|---|---|---|---|\n")
    for c, r in res["per_class"].items():
        md.append(f"| {c} | {r['precision']:.2f} | {r['recall']:.2f} | {r['f1-score']:.2f} | {int(r['support'])} |\n")
    md.append("\nConfusion matrix (rows = true, cols = predicted, same order as the table):\n\n```\n")
    md.extend(" ".join(f"{v:3d}" for v in row) + "\n" for row in res["confusion_matrix"]["rows_true_cols_pred"])
    md.append("```\n")
    (REPORTS / f"{name}.md").write_text("".join(md))
    print("".join(md[:3]))
