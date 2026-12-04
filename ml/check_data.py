"""Step 2b - automated data-integrity checks on the processed splits.

    python ml/check_data.py          # exits 1 on any hard failure

Checks, per task:
  corrupt     every image decodes fully (PIL load), is RGB-convertible and at least 32 px
  labels      no missing labels, every label in the known class list, every class present in every split
  balance     per-split class counts and max/min ratio
  exact dupes identical pixels (md5 of decoded RGB) / identical normalised text, within and across splits
  near dupes  perceptual hash (pHash, 64 bit) Hamming distance <= 4 / TF-IDF cosine >= 0.9, across splits
  leakage     skin: no source group in two splits
  filenames   skin: raw file names that name a *different* class than their folder (flagged, not changed)

Hard failures: corrupt images, unknown labels, a missing class, a skin group in two splits, exact duplicates
across splits for skin or symptoms (our own splits). Breeds uses the official Oxford-IIIT split, which we
do not alter; its cross-split near-duplicates are reported as a known property of the benchmark.
Writes ml/reports/data_checks.{json,md}.
"""
import hashlib
import json
import sys
from pathlib import Path

import imagehash
import numpy as np
import pandas as pd
from PIL import Image

ML = Path(__file__).parent
D = ML / "data" / "processed"
REPORTS = ML / "reports"
PHASH_MAX = 4
TEXT_COS_MIN = 0.9
SPLITS = ("train", "val", "test")


def load(task):
    return pd.concat([pd.read_csv(D / task / f"{s}.csv").assign(split=s) for s in SPLITS], ignore_index=True)


def cross_pairs(keys, splits):
    """Pairs of rows sharing a key whose splits differ -> {'train-test': n, ...}."""
    out = {}
    for _, idx in pd.Series(range(len(keys))).groupby(keys):
        idx = list(idx)
        for a in range(len(idx)):
            for b in range(a + 1, len(idx)):
                sa, sb = sorted((splits[idx[a]], splits[idx[b]]))
                k = f"{sa}-{sb}"
                out[k] = out.get(k, 0) + 1
    return out


def near_pairs(hashes, splits, max_dist):
    """All pairs within max_dist Hamming distance (64-bit hashes), counted by split pair; O(n^2) in numpy chunks."""
    h = np.array(hashes, dtype=np.uint64)
    pop = np.array([bin(i).count("1") for i in range(256)], dtype=np.uint8)
    counts, examples = {}, []
    for i in range(0, len(h), 512):
        x = h[i:i + 512, None] ^ h[None, :]
        dist = pop[x.view(np.uint8).reshape(*x.shape, 8)].sum(-1)
        for a, b in zip(*np.nonzero(dist <= max_dist)):
            a += i
            if a < b:
                k = "-".join(sorted((splits[a], splits[b])))
                counts[k] = counts.get(k, 0) + 1
                if splits[a] != splits[b] and len(examples) < 20:
                    examples.append((int(a), int(b), int(dist[a - i, b])))
    return counts, examples


def check_images(task, res, fail):
    df = load(task)
    md5s, ph, bad = [], [], []
    for p in df.path:
        try:
            with Image.open(ML / p) as im:
                im.load()
                im = im.convert("RGB")
                if min(im.size) < 32:
                    raise ValueError(f"tiny image {im.size}")
                md5s.append(hashlib.md5(im.tobytes()).hexdigest())
                ph.append(int(str(imagehash.phash(im)), 16))
        except Exception as e:  # noqa: BLE001 - any decode failure is a finding
            bad.append(f"{p}: {e}")
            md5s.append(f"bad{len(bad)}")
            ph.append(0)
    splits = df.split.tolist()
    exact = cross_pairs(md5s, splits)
    near, ex = near_pairs(ph, splits, PHASH_MAX)
    r = {"n": len(df), "corrupt": bad, "exact_duplicate_pairs": exact, f"phash_le{PHASH_MAX}_pairs": near,
         "cross_split_near_examples": [(df.path[a], df.path[b], d) for a, b, d in ex]}
    if bad:
        fail.append(f"{task}: {len(bad)} corrupt images")
    cross_exact = sum(v for k, v in exact.items() if k.split("-")[0] != k.split("-")[1])
    if task == "skin":
        if cross_exact:
            fail.append(f"skin: {cross_exact} exact duplicate pairs across splits")
        leak = df.groupby("group").split.nunique()
        r["groups"] = int(df.group.nunique())
        r["groups_in_two_splits"] = int((leak > 1).sum())
        if (leak > 1).any():
            fail.append("skin: source group in more than one split")
    res[task].update(r)
    return df


def check_labels(task, df, classes, res, fail):
    bal = df.groupby(["label", "split"]).size().unstack(fill_value=0).reindex(columns=list(SPLITS), fill_value=0)
    unknown = sorted(set(df.label.dropna()) - set(classes))
    missing = int(df.label.isna().sum())
    absent = {s: sorted(set(classes) - set(df[df.split == s].label)) for s in SPLITS}
    res[task].update({"classes": len(classes), "missing_labels": missing, "unknown_labels": unknown,
                      "classes_absent_from_split": {k: v for k, v in absent.items() if v},
                      "balance_max_over_min": {s: round(float(bal[s].max() / max(bal[s].min(), 1)), 2) for s in SPLITS},
                      "counts": bal.to_dict()})
    if unknown or missing or any(absent.values()):
        fail.append(f"{task}: label problems (unknown {unknown}, missing {missing}, absent {absent})")


def skin_filenames(res):
    """Raw file names often carry the uploader's label; flag those naming another class."""
    words = {"Bacterial_dermatosis": ("bac",), "Fungal_infections": ("fung",), "Healthy": ("healthy",),
             "Hypersensitivity_allergic_dermatosis": ("hypersens", "allerg", "atopic", "hps")}
    flagged = []
    for cls_dir in sorted(p for p in (ML / "data" / "raw" / "skin").iterdir() if p.is_dir()):
        for f in cls_dir.iterdir():
            n = f.name.lower()
            other = [c for c, ws in words.items() if c != cls_dir.name and any(w in n for w in ws)]
            if other and ".rf." not in n:  # Roboflow hashes are random hex, e.g. "...bac9cb..."
                flagged.append(f"{cls_dir.name}/{f.name} -> name suggests {other}")
    res["skin"]["filename_label_conflicts"] = flagged


def check_text(res, fail):
    from sklearn.feature_extraction.text import TfidfVectorizer
    df = load("symptoms")
    norm = df.text.str.lower().str.replace(r"[^a-z0-9 ]", "", regex=True).str.split().str.join(" ")
    splits = df.split.tolist()
    exact = cross_pairs(norm.tolist(), splits)
    X = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True).fit_transform(df.text)
    S = (X @ X.T).tocoo()
    near = {}
    for a, b, v in zip(S.row, S.col, S.data):
        if a < b and v >= TEXT_COS_MIN:
            k = "-".join(sorted((splits[a], splits[b])))
            near[k] = near.get(k, 0) + 1
    res["symptoms"].update({"n": len(df), "exact_duplicate_pairs_normalised": exact,
                            f"tfidf_cos_ge{TEXT_COS_MIN}_pairs": near,
                            "record_types": df.record_type.value_counts().to_dict()})
    if any(k.split("-")[0] != k.split("-")[1] for k in exact):
        fail.append("symptoms: identical (normalised) sentences across splits")
    return df


if __name__ == "__main__":
    res, fail = {"breeds": {}, "skin": {}, "symptoms": {}}, []
    for task in ("breeds", "skin"):
        df = check_images(task, res, fail)
        check_labels(task, df, sorted(pd.read_csv(D / task / "train.csv").label.unique()), res, fail)
    skin_filenames(res)
    df = check_text(res, fail)
    check_labels("symptoms", df, sorted(df.label.unique()), res, fail)
    res["hard_failures"] = fail
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / "data_checks.json").write_text(json.dumps(res, indent=1, default=str))

    md = ["# Data checks\n\nGenerated by `ml/check_data.py`. Hard failures: " + (", ".join(fail) if fail else "**none**") + "\n\n"]
    for task in ("breeds", "skin", "symptoms"):
        r = res[task]
        md.append(f"## {task}\n\n| check | result |\n|---|---|\n| examples | {r['n']} |\n")
        if "corrupt" in r:
            md.append(f"| corrupt / undecodable images | {len(r['corrupt'])} |\n")
            md.append(f"| exact pixel-duplicate pairs (by split pair) | {r['exact_duplicate_pairs'] or 'none'} |\n")
            md.append(f"| pHash <= {PHASH_MAX} near-duplicate pairs (by split pair) | {r[f'phash_le{PHASH_MAX}_pairs'] or 'none'} |\n")
        else:
            md.append(f"| identical sentences after normalising (by split pair) | {r['exact_duplicate_pairs_normalised'] or 'none'} |\n")
            md.append(f"| TF-IDF cosine >= {TEXT_COS_MIN} pairs (by split pair) | {r[f'tfidf_cos_ge{TEXT_COS_MIN}_pairs'] or 'none'} |\n")
        md.append(f"| unknown / missing labels | {r['unknown_labels'] or 0} / {r['missing_labels']} |\n")
        md.append(f"| classes absent from a split | {r['classes_absent_from_split'] or 'none'} |\n")
        md.append(f"| class balance max/min per split | {r['balance_max_over_min']} |\n")
        if task == "skin":
            md.append(f"| source groups / groups in two splits | {r['groups']} / {r['groups_in_two_splits']} |\n")
            md.append(f"| file names naming another class | {len(r['filename_label_conflicts'])} |\n")
        md.append("\n")
        if r.get("cross_split_near_examples"):
            md.append("Cross-split near-duplicate examples (path, path, Hamming distance):\n\n")
            md.extend(f"- `{a}` / `{b}` ({d})\n" for a, b, d in r["cross_split_near_examples"][:10])
            md.append("\n")
        if r.get("filename_label_conflicts"):
            md.append("Skin files whose name suggests a different class (kept as labelled by the dataset author):\n\n")
            md.extend(f"- {x}\n" for x in r["filename_label_conflicts"])
            md.append("\n")
    (REPORTS / "data_checks.md").write_text("".join(md))
    print("".join(md))
    sys.exit(1 if fail else 0)
