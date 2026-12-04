"""Step 2 - preprocessing. Raw downloads -> clean, split, resized images + CSV manifests.

    python ml/preprocess.py                                  # public data only
    python ml/preprocess.py --feedback petguide-feedback.json  # + user corrections exported from the app
    python ml/preprocess.py --write-manifest                 # (re)record SHA-256 of every raw file

Every raw file is checked against ml/data_manifest.json (SHA-256) first; any missing, extra or changed
file stops the run, so a retrain can only ever start from the exact bytes the reported numbers came from.

Writes ml/data/processed/<task>/{images/, train.csv, val.csv, test.csv} and ml/reports/data_report.md.

  breeds    official Oxford-IIIT trainval -> 85/15 stratified train/val; official test split kept as test.
  skin      exact duplicates dropped (md5); colour-tinted non-photo frames excluded (see tinted()).
            Roboflow augmentations (`X_png.rf.<hash>.jpg`) are grouped by their source name, and images within pHash distance 4 join the same group, so copies of
            one photo never straddle train and test. Then a stratified *group* split 60/20/20 (models are
            selected by group k-fold CV on train+val; the 20% test split is touched once).
  symptoms  exact duplicate sentences dropped, stratified 70/15/15 by condition.

User feedback (the app's "Data & Model" export) is only ever added to *train*, so test numbers stay
comparable between retrains.
"""
import argparse
import base64
import hashlib
import io
import json
from collections import Counter
from pathlib import Path

import imagehash
import numpy as np
import pandas as pd
from PIL import Image
from sklearn.model_selection import StratifiedGroupKFold, train_test_split

ML = Path(__file__).parent
RAW = ML / "data" / "raw"
OUT = ML / "data" / "processed"
REPORTS = ML / "reports"
SEED = 42
SHORT_SIDE = 512  # stored size; big enough for 384-448 px models after the 0.875 centre crop
MANIFEST = ML / "data_manifest.json"


def raw_files():
    return sorted(p for p in RAW.rglob("*") if p.is_file() and ".cache" not in p.parts)


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def manifest(write=False):
    """SHA-256 of every raw file. write=True records it; otherwise any difference is fatal."""
    now = {str(p.relative_to(RAW)): sha256(p) for p in raw_files()}
    if write:
        MANIFEST.write_text(json.dumps({"algorithm": "sha256", "root": "ml/data/raw", "files": now}, indent=1, sort_keys=True) + "\n")
        return f"Manifest written: {len(now)} raw files.\n\n"
    want = json.loads(MANIFEST.read_text())["files"]
    missing, extra = sorted(set(want) - set(now)), sorted(set(now) - set(want))
    changed = sorted(k for k in set(want) & set(now) if want[k] != now[k])
    if missing or extra or changed:
        raise SystemExit(f"raw data does not match {MANIFEST.name}: missing {missing[:5]}, extra {extra[:5]}, changed {changed[:5]}")
    return f"Raw data verified: {len(now)} files match `ml/data_manifest.json` (SHA-256).\n\n"


def save_image(img, path):
    img = img.convert("RGB")
    w, h = img.size
    s = SHORT_SIDE / min(w, h)
    if s < 1:
        img = img.resize((round(w * s), round(h * s)), Image.BILINEAR)
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, quality=92)


PHASH_MAX = 4  # Hamming distance at or below which two images count as copies of one photo


def tinted(img):
    """True for the dataset's colour-filtered video-style frames: one flat, saturated vertical bar on BOTH the left
    and right edges around a monochrome (red/green/blue/orange) picture. ~35% of the skin set; not real photos."""
    small = img.convert("RGB").resize((128, 128))
    rgb = np.asarray(small, dtype=np.float32)
    sat = np.asarray(small.convert("HSV"), dtype=np.float32)[..., 1]
    sides = set()
    for x in [*range(0, 14), *range(114, 128)]:
        col = rgb[:, x]
        if col.max(1).mean() >= 60 and sat[:, x].mean() > 50 and col.std(0).mean() < 10:
            sides.add(x < 64)
    return len(sides) == 2


def phash(img):
    """64-bit perceptual hash (DCT of the grey image): survives re-encoding, resizing and colour/hue shifts."""
    return int(str(imagehash.phash(img.convert("RGB"))), 16)


def write_splits(task, df, report):
    d = OUT / task
    for split in ("train", "val", "test"):
        part = df[df.split == split].drop(columns=["split"])
        part.to_csv(d / f"{split}.csv", index=False)
    counts = df.groupby(["label", "split"]).size().unstack(fill_value=0)
    report.append(f"## {task}\n\n{len(df)} examples, {df.label.nunique()} classes\n\n")
    report.append("```\n" + counts[["train", "val", "test"]].to_string() + "\n```\n\n")


def breeds(report):
    files = sorted((RAW / "breeds" / "data").glob("*.parquet"))
    names = [
        "abyssinian", "american_bulldog", "american_pit_bull_terrier", "basset_hound", "beagle", "bengal",
        "birman", "bombay", "boxer", "british_shorthair", "chihuahua", "egyptian_mau", "english_cocker_spaniel",
        "english_setter", "german_shorthaired", "great_pyrenees", "havanese", "japanese_chin", "keeshond",
        "leonberger", "maine_coon", "miniature_pinscher", "newfoundland", "persian", "pomeranian", "pug",
        "ragdoll", "russian_blue", "saint_bernard", "samoyed", "scottish_terrier", "shiba_inu", "siamese",
        "sphynx", "staffordshire_bull_terrier", "wheaten_terrier", "yorkshire_terrier",
    ]
    rows = []
    for f in files:
        official = "test" if f.name.startswith("test") else "train"
        for r in pd.read_parquet(f).itertuples():
            path = OUT / "breeds" / "images" / f"{r.image_id}.jpg"
            if not path.exists():
                save_image(Image.open(io.BytesIO(r.image["bytes"])), path)
            rows.append({"path": str(path.relative_to(ML)), "label": names[r.label], "split": official})
    df = pd.DataFrame(rows)
    tr = df[df.split == "train"].index
    _, val_idx = train_test_split(tr, test_size=0.15, stratify=df.loc[tr, "label"], random_state=SEED)
    df.loc[val_idx, "split"] = "val"
    write_splits("breeds", df, report)
    return df


def skin(report):
    rows, seen, dupes = [], set(), 0
    for cls_dir in sorted(p for p in (RAW / "skin").iterdir() if p.is_dir()):
        for f in sorted(cls_dir.iterdir()):
            if f.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp"):
                continue
            md5 = hashlib.md5(f.read_bytes()).hexdigest()
            if md5 in seen:
                dupes += 1
                continue
            seen.add(md5)
            img = Image.open(f)
            source = f.name.split(".rf.")[0] if ".rf." in f.name else f.stem
            rows.append({"src": f, "label": cls_dir.name, "group": f"{cls_dir.name}/{source}", "ph": phash(img),
                         "tinted": tinted(img)})
    df = pd.DataFrame(rows)
    # The colour-tinted frames are excluded: they are not photos a user would take, they come in families of the
    # same frame in ~10 tints (leakage pHash cannot see, because the tint changes luminance), and they cluster
    # in Fungal/Healthy, which lets a model score by tint. Listed in excluded.csv for transparency.
    (OUT / "skin").mkdir(parents=True, exist_ok=True)
    df[df.tinted].assign(src=lambda d: d.src.map(lambda x: str(Path(x).relative_to(RAW))))[["src", "label"]].to_csv(
        OUT / "skin" / "excluded_tinted.csv", index=False)
    excluded = df[df.tinted].label.value_counts().to_dict()
    df = df[~df.tinted].reset_index(drop=True)
    # union groups with near-identical pHash (same photo re-saved, resized or hue-shifted under another name)
    parent = {g: g for g in df.group}

    def find(g):
        while parent[g] != g:
            g = parent[g]
        return g

    ph = df.ph.tolist()
    near_dupes = 0
    for i in range(len(ph)):
        for j in range(i + 1, len(ph)):
            if bin(ph[i] ^ ph[j]).count("1") <= PHASH_MAX:
                near_dupes += 1
                parent[find(df.group[j])] = find(df.group[i])
    df["group"] = df.group.map(find)

    # 60/20/20 stratified group split: 5 folds of ~20%, hold out fold 0 as test, fold 1 as val. The set is small
    # (~250 photos, ~160 sources), so test gets 20% rather than 15% to keep its estimate less noisy.
    sgkf = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=SEED)
    df["split"] = "train"
    folds = list(sgkf.split(df, df.label, df.group))
    df.loc[df.index[folds[0][1]], "split"] = "test"
    df.loc[df.index[folds[1][1]], "split"] = "val"
    assert not set(df[df.split == "test"].group) & set(df[df.split != "test"].group), "group leak"

    paths = []
    for r in df.itertuples():
        path = OUT / "skin" / "images" / r.label / f"{hashlib.md5(str(r.src).encode()).hexdigest()[:12]}.jpg"
        if not path.exists():
            save_image(Image.open(r.src), path)
        paths.append(str(path.relative_to(ML)))
    df["path"] = paths
    out = df[["path", "label", "group", "split"]]
    write_splits("skin", out, report)
    report.append(
        f"Skin cleaning: {dupes} exact duplicate files dropped; {sum(excluded.values())} colour-tinted frames excluded "
        f"{excluded} (list: data/processed/skin/excluded_tinted.csv); {df.group.nunique()} source groups "
        f"(Roboflow copies + {near_dupes} pHash <= {PHASH_MAX} pairs merged, labels may differ); no group appears in more than one split.\n\n"
    )
    return out


def symptoms(report):
    df = pd.read_parquet(RAW / "symptoms" / "data" / "train-00000-of-00001.parquet")
    n = len(df)
    df["text"] = df.text.str.strip()
    df = df.drop_duplicates("text").rename(columns={"condition": "label"}).reset_index(drop=True)
    rest, test = train_test_split(df.index, test_size=0.15, stratify=df.label, random_state=SEED)
    train, val = train_test_split(rest, test_size=0.15 / 0.85, stratify=df.loc[rest, "label"], random_state=SEED)
    df["split"] = "train"
    df.loc[val, "split"] = "val"
    df.loc[test, "split"] = "test"
    (OUT / "symptoms").mkdir(parents=True, exist_ok=True)
    write_splits("symptoms", df[["text", "label", "record_type", "split"]], report)
    report.append(f"Symptoms cleaning: {n - len(df)} exact duplicate sentences dropped. The text is LLM-generated (synthetic).\n\n")


def add_feedback(export_path, report):
    """Append user-confirmed / corrected labels from the app export to each task's train.csv."""
    data = json.loads(Path(export_path).read_text())
    known = {t: set(pd.read_csv(OUT / t / "train.csv").label) for t in ("breeds", "skin", "symptoms")}
    task_of = {"breed": "breeds", "skin": "skin", "symptom": "symptoms"}
    added, skipped = Counter(), Counter()
    new_rows = {t: [] for t in known}
    for i, item in enumerate(data.get("items", [])):
        task = task_of.get(item.get("task"))
        label = item.get("label")
        if task is None or label not in known[task]:
            skipped[item.get("task")] += 1  # e.g. a rabbit: not a class this model can learn
            continue
        if task == "symptoms":
            new_rows[task].append({"text": item["text"], "label": label, "record_type": "User Feedback"})
        else:
            raw = base64.b64decode(item["image"].split(",", 1)[1])
            path = OUT / task / "images" / "feedback" / f"{hashlib.md5(raw).hexdigest()[:12]}.jpg"
            save_image(Image.open(io.BytesIO(raw)), path)
            row = {"path": str(path.relative_to(ML)), "label": label}
            if task == "skin":
                row["group"] = f"feedback/{path.stem}"
            new_rows[task].append(row)
        added[task] += 1
    for task, rows in new_rows.items():
        if rows:
            tr = pd.read_csv(OUT / task / "train.csv")
            col = "text" if task == "symptoms" else "path"
            pd.concat([tr, pd.DataFrame(rows)]).drop_duplicates(col).to_csv(OUT / task / "train.csv", index=False)
    report.append(f"## User feedback ({export_path})\n\nAdded to train: {dict(added)}; skipped (unknown label/task): {dict(skipped)}\n\n")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--feedback", help="JSON export from the app's Data & Model screen")
    ap.add_argument("--write-manifest", action="store_true", help="record raw-file hashes instead of verifying them")
    args = ap.parse_args()
    report = ["# Data report\n\nGenerated by `ml/preprocess.py`.\n\n", manifest(write=args.write_manifest)]
    breeds(report)
    skin(report)
    symptoms(report)
    if args.feedback:
        add_feedback(args.feedback, report)
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / "data_report.md").write_text("".join(report))
    print("".join(report))
