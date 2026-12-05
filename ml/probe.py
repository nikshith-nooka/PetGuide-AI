"""Step 3c - frozen foundation-model features + a linear head (the "linear probe" protocol of CLIP / DINOv2).

    python ml/probe.py extract --task breeds --backbone dinov2_vitl14     # cache features (all splits)
    python ml/probe.py select  --task breeds                              # pick C per backbone on val (breeds)
    python ml/probe.py select  --task skin                                # nested group 5-fold CV on train+val (skin)
    python ml/probe.py test    --task breeds                              # ONE pass over test, after selection is frozen
    python ml/probe.py export  --task breeds --backbone dinov2_vits14 --out breeds [--quantize int8|int4w]

Why: a linear head on DINOv2 / CLIP features is how the papers report their Oxford-IIIT Pet numbers, it needs
no fine-tuning (so it cannot overfit 200 skin photos the way a fine-tuned CNN does), and the backbone + head
exports to one ONNX graph the browser runs like any other model.

Features: DINOv2 = [CLS token, mean of patch tokens] (the paper's linear-eval feature); CLIP = pooled image
embedding before the projection. Train features are computed for several views of every image (flips; for
skin, all 8 rotations/flips because lesions have no "up") and every view is a training row. Val/test/CV
scoring uses the single centre view only, i.e. exactly what the exported model sees.

Selection never reads test: `select` writes ml/reports/probe_<task>_selection.json; `test` refuses to run
without it and only scores the configuration recorded there (plus, for the benchmark table, every backbone
at its own val-selected C). Every run is logged to ml/reports/runs/.
"""
import argparse
import json
import platform
import time
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from PIL import Image
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix
from sklearn.model_selection import StratifiedGroupKFold

ML = Path(__file__).parent
D = ML / "data" / "processed"
FEATS = ML / "data" / "features"
REPORTS = ML / "reports"
MODELS = ML.parent / "public" / "models"
CROP = 0.875
SEED = 42
IMAGENET = ([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
OPENAI = ([0.48145466, 0.4578275, 0.40821073], [0.26862954, 0.26130258, 0.27577711])
BACKBONES = {  # name: (timm id, input size, (mean, std), kind)
    "dinov2_vits14": ("vit_small_patch14_dinov2.lvd142m", 224, IMAGENET, "dinov2"),
    "dinov2_vitb14": ("vit_base_patch14_dinov2.lvd142m", 224, IMAGENET, "dinov2"),
    "dinov2_vitl14": ("vit_large_patch14_dinov2.lvd142m", 224, IMAGENET, "dinov2"),
    "dinov2_vitg14": ("vit_giant_patch14_dinov2.lvd142m", 224, IMAGENET, "dinov2"),
    "dinov2_vitb14_448": ("vit_base_patch14_dinov2.lvd142m", 448, IMAGENET, "dinov2"),
    "dinov2_vitl14_448": ("vit_large_patch14_dinov2.lvd142m", 448, IMAGENET, "dinov2"),
    "clip_vitl14_336": ("vit_large_patch14_clip_336.openai", 336, OPENAI, "clip"),
}
# numpy 2.0 + macOS Accelerate emits spurious "divide by zero/overflow encountered in matmul" warnings; proba()
# asserts the outputs are finite, so a real numerical problem still stops the run.
warnings.filterwarnings("ignore", r".*encountered in matmul")
C_GRID = (0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1.0, 3.0)
UNSURE_BELOW = {"breeds": 0.45, "skin": 0.55}


class Embed(nn.Module):
    """Backbone -> feature vector; with a head attached, -> logits. This whole module is what gets exported."""

    def __init__(self, name, head=None):
        super().__init__()
        import timm
        tid, size, _, self.kind = BACKBONES[name]
        self.m = timm.create_model(tid, pretrained=True, num_classes=0, img_size=size)
        self.head = head

    def forward(self, x):
        if self.kind == "dinov2":
            t = self.m.forward_features(x)
            f = torch.cat([t[:, 0], t[:, self.m.num_prefix_tokens:].mean(1)], 1)
        else:
            f = self.m(x)
        return f if self.head is None else self.head(f)


def load_image(path, size, mean, std, view=0):
    """Centre square crop (CROP x short side) -> size x size -> normalise; view = one of 8 dihedral transforms."""
    img = Image.open(ML / path).convert("RGB")
    w, h = img.size
    s = min(w, h) * CROP
    img = img.resize((size, size), Image.BILINEAR, box=((w - s) / 2, (h - s) / 2, (w + s) / 2, (h + s) / 2))
    x = torch.from_numpy(np.asarray(img, dtype=np.float32) / 255.0).permute(2, 0, 1)
    if view & 4:
        x = x.transpose(1, 2)
    if view & 1:
        x = x.flip(2)
    if view & 2:
        x = x.flip(1)
    return (x - torch.tensor(mean)[:, None, None]) / torch.tensor(std)[:, None, None]


def splits(task):
    return {s: pd.read_csv(D / task / f"{s}.csv") for s in ("train", "val", "test")}


def extract(task, name, bs=32):
    """Features for every image: train+val get all augmentation views, test only the centre view."""
    _, size, (mean, std), _ = BACKBONES[name]
    views = {"breeds": [0, 1], "skin": list(range(8))}[task]
    dev = "mps" if torch.backends.mps.is_available() else "cpu"
    model = Embed(name).eval().to(dev)
    out = {}
    for split, df in splits(task).items():
        vs = views if split != "test" else [0]
        F = []
        t0 = time.time()
        for v in vs:
            rows = []
            for i in range(0, len(df), bs):
                x = torch.stack([load_image(p, size, mean, std, v) for p in df.path[i:i + bs]]).to(dev)
                with torch.no_grad():
                    rows.append(model(x).float().cpu().numpy())
            F.append(np.concatenate(rows))
        out[split] = np.stack(F, 1)  # [n, views, d]
        print(f"{task}/{name}/{split}: {out[split].shape} in {time.time() - t0:.0f}s", flush=True)
    FEATS.mkdir(parents=True, exist_ok=True)
    np.savez(FEATS / f"{task}_{name}.npz", **out, **{f"{s}_paths": df.path.values for s, df in splits(task).items()})


def feats(task, name):
    z = np.load(FEATS / f"{task}_{name}.npz", allow_pickle=True)
    sp = splits(task)
    for s in sp:  # cache must match the current split files exactly
        assert list(z[f"{s}_paths"]) == list(sp[s].path), f"stale feature cache for {task}/{name}; re-run extract"
    return {s: z[s] for s in sp}, sp


def fit(X, y, C):
    """Standardise + multinomial logistic regression. X: [n, views, d]; every view is a row."""
    n, v, d = X.shape
    Xf, yf = X.reshape(n * v, d), np.repeat(y, v)
    mu, sd = Xf.mean(0), Xf.std(0) + 1e-6
    clf = LogisticRegression(C=C, max_iter=5000)
    clf.fit((Xf - mu) / sd, yf)
    return clf, mu, sd


def proba(model, X):
    clf, mu, sd = model
    P = clf.predict_proba((X[:, 0] - mu) / sd)  # centre view only
    assert np.isfinite(P).all(), "non-finite probabilities"
    return P


def group_cv(X, y, groups, C, k=5, seed=SEED):
    """Per-fold accuracy and pooled out-of-fold predictions."""
    accs, pred = [], np.zeros(len(y), dtype=int)
    for tr, va in StratifiedGroupKFold(k, shuffle=True, random_state=seed).split(X[:, 0], y, groups):
        p = proba(fit(X[tr], y[tr], C), X[va]).argmax(1)
        pred[va] = p
        accs.append(float((p == y[va]).mean()))
    return accs, pred


def nested_cv(X, y, groups, k=5):
    """Outer group k-fold for the estimate; C chosen inside each outer-train fold by inner group CV."""
    accs, pred, chosen = [], np.zeros(len(y), dtype=int), []
    for tr, va in StratifiedGroupKFold(k, shuffle=True, random_state=SEED).split(X[:, 0], y, groups):
        inner = {C: np.mean(group_cv(X[tr], y[tr], groups[tr], C, k=4, seed=SEED + 1)[0]) for C in C_GRID}
        C = max(inner, key=inner.get)
        p = proba(fit(X[tr], y[tr], C), X[va]).argmax(1)
        pred[va], accs = p, accs + [float((p == y[va]).mean())]
        chosen.append(C)
    return accs, pred, chosen


def log_run(kind, cfg, metrics):
    import sklearn
    import timm
    runs = REPORTS / "runs"
    runs.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    rec = {"kind": kind, "time": stamp, "config": cfg, "metrics": metrics, "seed": SEED,
           "versions": {"python": platform.python_version(), "torch": torch.__version__, "timm": timm.__version__,
                        "sklearn": sklearn.__version__, "numpy": np.__version__}}
    (runs / f"{stamp}_{kind}.json").write_text(json.dumps(rec, indent=1))


def per_class(y, pred, classes):
    cm = confusion_matrix(y, pred, labels=range(len(classes)))
    return {"recall": {c: round(float(cm[i, i] / max(cm[i].sum(), 1)), 4) for i, c in enumerate(classes)},
            "confusion_rows_true_cols_pred": cm.tolist()}


def available(task):
    return [b for b in BACKBONES if (FEATS / f"{task}_{b}.npz").exists()]


def select(task):
    res = {"task": task, "backbones": {}}
    for b in available(task):
        F, sp = feats(task, b)
        classes = sorted(sp["train"].label.unique())
        if task == "breeds":  # fit on train, score val, per C
            ytr, yva = (np.array([classes.index(c) for c in sp[s].label]) for s in ("train", "val"))
            scores = {C: float((proba(fit(F["train"], ytr, C), F["val"]).argmax(1) == yva).mean()) for C in C_GRID}
            C = max(scores, key=scores.get)
            res["backbones"][b] = {"val_acc_by_C": scores, "C": C, "val_acc": scores[C]}
            print(f"{b}: val {scores[C]:.4f} @ C={C}  {scores}", flush=True)
        else:  # nested group CV over train+val
            df = pd.concat([sp["train"], sp["val"]], ignore_index=True)
            X = np.concatenate([F["train"], F["val"]])
            y, g = np.array([classes.index(c) for c in df.label]), df.group.values
            accs, pred, chosen = nested_cv(X, y, g)
            full = {C: float(np.mean(group_cv(X, y, g, C)[0])) for C in C_GRID}
            C = max(full, key=full.get)
            res["backbones"][b] = {"nested_cv_acc_mean": float(np.mean(accs)), "nested_cv_acc_std": float(np.std(accs)),
                                   "nested_cv_per_fold": accs, "inner_chosen_C": chosen,
                                   "cv_acc_by_C": full, "C": C, **per_class(y, pred, classes)}
            print(f"{b}: nested CV {np.mean(accs):.4f} +- {np.std(accs):.4f} (inner C {chosen}); final C={C}", flush=True)
    key = "val_acc" if task == "breeds" else "nested_cv_acc_mean"
    res["selected"] = max(res["backbones"], key=lambda b: res["backbones"][b][key])
    res["note"] = ("breeds: C chosen on val (model fit on train). skin: estimate = nested group 5-fold CV over train+val "
                   "(C picked by inner 4-fold CV inside each outer-train fold); final C = best plain 5-fold CV. Test unused.")
    (REPORTS / f"probe_{task}_selection.json").write_text(json.dumps(res, indent=1))
    log_run(f"probe_select_{task}", {"task": task, "C_grid": C_GRID, "backbones": list(res["backbones"])},
            {b: {k: v for k, v in r.items() if k in ("val_acc", "C", "nested_cv_acc_mean", "nested_cv_acc_std")}
             for b, r in res["backbones"].items()})
    print("selected:", res["selected"])


def final_head(task, b, C):
    """Refit on train+val at the selected C; returns (model, classes)."""
    F, sp = feats(task, b)
    classes = sorted(sp["train"].label.unique())
    y = np.array([classes.index(c) for c in pd.concat([sp["train"], sp["val"]]).label])
    return fit(np.concatenate([F["train"], F["val"]]), y, C), classes, F, sp


def test(task):
    sel = json.loads((REPORTS / f"probe_{task}_selection.json").read_text())
    res = {"task": task, "selected": sel["selected"], "backbones": {}}
    for b, r in sel["backbones"].items():
        model, classes, F, sp = final_head(task, b, r["C"])
        y = np.array([classes.index(c) for c in sp["test"].label])
        P = proba(model, F["test"])
        top3 = float((np.argsort(-P, 1)[:, :3] == y[:, None]).any(1).mean())
        cm = confusion_matrix(y, P.argmax(1), labels=range(len(classes)))
        res["backbones"][b] = {"C": r["C"], "test_acc": float((P.argmax(1) == y).mean()), "test_top3": top3,
                               "test_mean_per_class_acc": float(np.mean(np.diag(cm) / cm.sum(1))),
                               "n_test": int(len(y)), **per_class(y, P.argmax(1), classes)}
        print(f"{b}: test {res['backbones'][b]['test_acc']:.4f} (mean per-class "
              f"{res['backbones'][b]['test_mean_per_class_acc']:.4f}, top-3 {top3:.4f})", flush=True)
    (REPORTS / f"probe_{task}_test.json").write_text(json.dumps(res, indent=1))
    log_run(f"probe_test_{task}", {"task": task, "selection": sel["selected"]},
            {b: {k: v for k, v in r.items() if k.startswith("test")} for b, r in res["backbones"].items()})


def export(task, b, out_name, quantize):
    import onnxruntime as ort
    sel = json.loads((REPORTS / f"probe_{task}_selection.json").read_text())
    C = sel["backbones"][b]["C"]
    (clf, mu, sd), classes, F, sp = final_head(task, b, C)
    # fold the standardisation into the linear layer: W (x - mu) / sd + c
    W = clf.coef_ / sd
    lin = nn.Linear(W.shape[1], W.shape[0])
    lin.weight.data = torch.tensor(W, dtype=torch.float32)
    lin.bias.data = torch.tensor(clf.intercept_ - W @ mu, dtype=torch.float32)
    model = Embed(b, lin).eval()
    _, size, (mean, std), _ = BACKBONES[b]
    MODELS.mkdir(parents=True, exist_ok=True)
    path = MODELS / f"{out_name}.onnx"
    tmp = path.with_suffix(".fp32.onnx")
    torch.onnx.export(model, torch.randn(1, 3, size, size), str(tmp), dynamo=False, opset_version=17,
                      input_names=["input"], output_names=["logits"],
                      dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}})
    # parity on real val images: ONNX fp32 vs PyTorch, and vs the sklearn probe on cached features
    df = sp["val"].head(32)
    x = torch.stack([load_image(p, size, mean, std) for p in df.path])
    with torch.no_grad():
        ref = model(x).numpy()
    run = lambda f: ort.InferenceSession(str(f), providers=["CPUExecutionProvider"]).run(None, {"input": x.numpy()})[0]
    o32 = run(tmp)
    sk = clf.decision_function((F["val"][:32, 0] - mu) / sd)
    parity = {"max_abs_onnx_vs_torch": float(np.abs(o32 - ref).max()),
              "top1_agree_onnx_vs_torch": float((o32.argmax(1) == ref.argmax(1)).mean()),
              "max_abs_torch_vs_sklearn": float(np.abs(ref - sk).max())}
    assert parity["top1_agree_onnx_vs_torch"] == 1.0 and parity["max_abs_onnx_vs_torch"] < 1e-2, parity
    if quantize:
        import onnx
        g = onnx.load(str(tmp)).graph
        head = [n.name for n in g.node if "logits" in n.output]  # the linear head (W / sd has a very wide range)
        parity["fp32_excluded_nodes"] = head
        if quantize == "int8":  # dynamic int8: int8 weights per channel AND int8 activations per tensor
            from onnxruntime.quantization import QuantType, quantize_dynamic
            quantize_dynamic(str(tmp), str(path), weight_type=QuantType.QInt8, op_types_to_quantize=["MatMul", "Gemm"],
                             per_channel=True, nodes_to_exclude=head)
        else:  # "int4w": 4-bit weight-only blocks (MatMulNBits), activations stay fp32 - survives DINOv2's
            # outlier activation channels, which wreck per-tensor int8 activations on ViT-B (measured 31% on val)
            from onnxruntime.quantization.matmul_4bits_quantizer import MatMul4BitsQuantizer
            q = MatMul4BitsQuantizer(onnx.load(str(tmp)), block_size=32, is_symmetric=True, nodes_to_exclude=head)
            q.process()
            q.model.save_model_to_file(str(path), use_external_data_format=False)
        # quantisation cost on ALL val images. The head was refit on train+val, so absolute val accuracy is
        # optimistic; the fp32 -> quantised difference on the same images is what this measures.
        yv = np.array([classes.index(c) for c in sp["val"].label])
        acc = {}
        for tag, f in (("fp32", tmp), ("quant", path)):
            sess = ort.InferenceSession(str(f), providers=["CPUExecutionProvider"])
            P = np.concatenate([sess.run(None, {"input": torch.stack([load_image(q, size, mean, std) for q in sp["val"].path[i:i + 32]]).numpy()})[0]
                                for i in range(0, len(yv), 32)]).argmax(1)
            acc[tag] = P
        parity["val_acc_fp32_onnx"] = float((acc["fp32"] == yv).mean())
        parity["val_acc_quant_onnx"] = float((acc["quant"] == yv).mean())
        parity["val_top1_agree_quant_vs_fp32"] = float((acc["quant"] == acc["fp32"]).mean())
        tmp.unlink()
        # allow 1 point, or one image when val is too small to resolve 1 point (skin: 52 images)
        tol = max(0.01, 1 / len(yv) + 1e-9)
        assert parity["val_acc_fp32_onnx"] - parity["val_acc_quant_onnx"] <= tol, f"{quantize} costs more than {tol:.3f} on val: {parity}"
    else:
        tmp.replace(path)
    r = sel["backbones"][b]
    meta = {"task": task, "arch": f"{b}+linear", "classes": classes, "input": [1, 3, size, size], "crop": CROP,
            "mean": mean, "std": std, "unsure_below": UNSURE_BELOW[task], "quantized": quantize,
            "val_acc": round(r["val_acc"], 4) if "val_acc" in r else None}
    if "nested_cv_acc_mean" in r:
        meta["cv_acc"] = [round(r["nested_cv_acc_mean"], 4), round(r["nested_cv_acc_std"], 4)]
    (MODELS / f"{out_name}.json").write_text(json.dumps(meta, indent=1))
    log_run(f"export_{out_name}", {"task": task, "backbone": b, "C": C, "quantize": quantize},
            {**parity, "bytes": path.stat().st_size})
    print(f"-> {path} ({path.stat().st_size / 1e6:.1f} MB) parity {parity}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["extract", "select", "test", "export"])
    ap.add_argument("--task", choices=["breeds", "skin"], required=True)
    ap.add_argument("--backbone", choices=list(BACKBONES))
    ap.add_argument("--out", help="export: public/models/<out>.{onnx,json}")
    ap.add_argument("--quantize", choices=["int8", "int4w"], help="int8 = dynamic int8; int4w = 4-bit weight-only")
    a = ap.parse_args()
    torch.manual_seed(SEED)
    if a.cmd == "extract":
        extract(a.task, a.backbone)
    elif a.cmd == "select":
        select(a.task)
    elif a.cmd == "test":
        test(a.task)
    else:
        export(a.task, a.backbone, a.out or a.task, a.quantize)
