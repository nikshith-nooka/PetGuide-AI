"""Does adding multispectral clinic images help the skin model on ordinary photos?

    python ml/skin_extra_data.py --backbone dinov2_vitl14

The 137 colour-banded frames preprocess.py excludes are byte-identical to images in the CC BY 4.0 Mendeley
dataset 5dbht54kw7 (Hwang et al. 2022, multispectral imaging device, 95 dogs, same 4 class names); that dataset
holds ~800 more such frames. Before downloading it we test the cheap proxy: add the 137 we already have to the
TRAINING folds only, and score on the same photo-only nested group CV as probe.py select. If 137 do not help,
800 more frames of the same kind (with an incomplete label file) are not a good bet either.
Writes ml/reports/skin_extra_data.json.
"""
import argparse
import json

import numpy as np
import pandas as pd
import torch
from sklearn.model_selection import StratifiedGroupKFold

from probe import BACKBONES, C_GRID, ML, REPORTS, SEED, Embed, feats, fit, group_cv, load_image, log_run, proba


def extra_feats(b):
    ex = pd.read_csv(ML / "data" / "processed" / "skin" / "excluded_tinted.csv")
    _, size, (mean, std), _ = BACKBONES[b]
    dev = "mps" if torch.backends.mps.is_available() else "cpu"
    m = Embed(b).eval().to(dev)
    F = []
    for v in range(8):
        with torch.no_grad():
            F.append(np.concatenate([m(torch.stack([load_image(f"data/raw/{p}", size, mean, std, v) for p in ex.src[i:i + 16]]).to(dev)).cpu().numpy()
                                     for i in range(0, len(ex), 16)]))
    return np.stack(F, 1), ex.label.values


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--backbone", default="dinov2_vitl14", choices=list(BACKBONES))
    b = ap.parse_args().backbone
    F, sp = feats("skin", b)
    classes = sorted(sp["train"].label.unique())
    df = pd.concat([sp["train"], sp["val"]], ignore_index=True)
    X, y, g = np.concatenate([F["train"], F["val"]]), np.array([classes.index(c) for c in df.label]), df.group.values
    Xe, ye = extra_feats(b)
    ye = np.array([classes.index(c) for c in ye])
    res = {}
    for name, add in (("photos_only", False), ("photos_plus_137_multispectral", True)):
        accs = []
        for tr, va in StratifiedGroupKFold(5, shuffle=True, random_state=SEED).split(X[:, 0], y, g):
            inner = {C: np.mean(group_cv(X[tr], y[tr], g[tr], C, k=4, seed=SEED + 1)[0]) for C in C_GRID}  # photos only
            C = max(inner, key=inner.get)
            Xt, yt = (np.concatenate([X[tr], Xe]), np.concatenate([y[tr], ye])) if add else (X[tr], y[tr])
            accs.append(float((proba(fit(Xt, yt, C), X[va]).argmax(1) == y[va]).mean()))
        res[name] = {"nested_cv_acc_mean": float(np.mean(accs)), "nested_cv_acc_std": float(np.std(accs)), "per_fold": accs}
        print(f"{name:32s} {np.mean(accs):.4f} +- {np.std(accs):.4f}  {np.round(accs, 3).tolist()}", flush=True)
    (REPORTS / "skin_extra_data.json").write_text(json.dumps({"backbone": b, **res}, indent=1))
    log_run("skin_extra_data", {"backbone": b}, res)
