"""Step 3a - train the image models (breeds and skin) by fine-tuning an ImageNet-pretrained CNN.

    python ml/train_image.py --task breeds --arch convnext_tiny
    python ml/train_image.py --task skin --arch efficientnet_b0 --cv 5   # group k-fold CV on train+val only
    python ml/train_image.py --task skin --arch efficientnet_b0 --full   # final model: train+val, fixed epochs

One script for both image tasks: they differ only in data, epochs and augmentation strength.
Model selection uses the val split (or CV); the test split is never touched here - see evaluate.py.
Writes ml/checkpoints/<task>_<arch>.pt (+ ml/reports/<task>_<arch>_cv.json with --cv).
"""
import argparse
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from PIL import Image
from sklearn.model_selection import StratifiedGroupKFold
from torchvision import models, transforms as T

ML = Path(__file__).parent
CKPT = ML / "checkpoints"
REPORTS = ML / "reports"
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]
SIZE = 224
CROP = 0.875  # centre square = 87.5% of the short side (the classic 224/256). The browser does the same.
SEED = 42

ARCHS = {
    # name: (constructor, weights, attribute path of the final Linear layer)
    "mobilenet_v3_large": (models.mobilenet_v3_large, models.MobileNet_V3_Large_Weights.IMAGENET1K_V2, ("classifier", 3)),
    "efficientnet_b0": (models.efficientnet_b0, models.EfficientNet_B0_Weights.IMAGENET1K_V1, ("classifier", 1)),
    "efficientnet_b2": (models.efficientnet_b2, models.EfficientNet_B2_Weights.IMAGENET1K_V1, ("classifier", 1)),
    "convnext_tiny": (models.convnext_tiny, models.ConvNeXt_Tiny_Weights.IMAGENET1K_V1, ("classifier", 2)),
}


def eval_transform(img):
    """Exactly what services/imageModel.ts does: centre square crop, resize to 224, ImageNet normalise, RGB CHW."""
    img = img.convert("RGB")
    w, h = img.size
    s = min(w, h) * CROP
    left, top = (w - s) / 2, (h - s) / 2
    img = img.resize((SIZE, SIZE), Image.BILINEAR, box=(left, top, left + s, top + s))
    x = torch.from_numpy(np.asarray(img, dtype=np.float32) / 255.0).permute(2, 0, 1)
    return T.functional.normalize(x, MEAN, STD)


def train_transform(task):
    if task == "skin":  # tiny dataset: heavier augmentation; lesions have no "up", so flip/rotate freely
        aug = [T.RandomResizedCrop(SIZE, scale=(0.3, 1.0)), T.RandomHorizontalFlip(), T.RandomVerticalFlip(),
               T.RandomRotation(30), T.TrivialAugmentWide()]
    else:
        aug = [T.RandomResizedCrop(SIZE, scale=(0.5, 1.0)), T.RandomHorizontalFlip(), T.ColorJitter(0.3, 0.3, 0.3, 0.03)]
    return T.Compose([*aug, T.ToTensor(), T.Normalize(MEAN, STD), T.RandomErasing(p=0.25)])


class Images(torch.utils.data.Dataset):
    def __init__(self, df, classes, tf):
        self.paths = [ML / p for p in df.path]
        self.y = [classes.index(c) for c in df.label]
        self.tf = tf

    def __len__(self):
        return len(self.paths)

    def __getitem__(self, i):
        return self.tf(Image.open(self.paths[i]).convert("RGB")), self.y[i]


def build(arch, n_classes, pretrained=True):
    ctor, weights, (seq, idx) = ARCHS[arch]
    m = ctor(weights=weights if pretrained else None)
    head = getattr(m, seq)
    head[idx] = nn.Linear(head[idx].in_features, n_classes)
    return m


HPARAMS = {  # task: (epochs, backbone lr, head lr, head-only warm-up epochs)
    "breeds": (12, 2e-4, 2e-3, 0),
    "skin": (30, 1e-4, 1e-3, 3),
}


def predict(model, x, tta):
    """Softmax probabilities; with tta, averaged over flips (h, plus v for skin)."""
    views = [x] + ([x.flip(3)] if tta else []) + ([x.flip(2)] if tta == "hv" else [])
    return torch.stack([model(v).softmax(1) for v in views]).mean(0)


def run(task, arch, train_df, val_df, classes, device, log=print):
    epochs, lr_body, lr_head, warmup = HPARAMS[task]
    tta = "hv" if task == "skin" else "h"
    torch.manual_seed(SEED)
    model = build(arch, len(classes)).to(device)
    loader = lambda df, tf, shuffle: torch.utils.data.DataLoader(
        Images(df, classes, tf), batch_size=32, shuffle=shuffle, num_workers=4, persistent_workers=True)
    tl = loader(train_df, train_transform(task), True)
    vl = loader(val_df, eval_transform, False) if val_df is not None and len(val_df) else None

    # inverse-frequency class weights (matters for skin; ~uniform for breeds)
    counts = train_df.label.value_counts().reindex(classes).fillna(0).values + 1
    w = torch.tensor(counts.sum() / (len(classes) * counts), dtype=torch.float32, device=device)
    loss_fn = nn.CrossEntropyLoss(weight=w, label_smoothing=0.1)

    _, _, (seq, idx) = ARCHS[arch]
    head_params = list(getattr(model, seq)[idx].parameters())
    head_ids = {id(p) for p in head_params}
    body = [p for p in model.parameters() if id(p) not in head_ids]
    opt = torch.optim.AdamW([{"params": body, "lr": lr_body}, {"params": head_params, "lr": lr_head}], weight_decay=0.05)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=[lr_body, lr_head], total_steps=epochs * len(tl), pct_start=0.15)

    out = {"best_acc": -1.0, "best_epoch": 0, "best_state": None}
    for ep in range(epochs):
        t0 = time.time()
        for p in body:  # freeze-then-unfreeze: train only the new head for the first `warmup` epochs
            p.requires_grad_(ep >= warmup)
        model.train()
        for x, y in tl:
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            loss = loss_fn(model(x), y)
            loss.backward()
            opt.step()
            sched.step()
        if vl is None:
            log(f"  epoch {ep + 1}/{epochs} loss {loss.item():.3f} ({time.time() - t0:.0f}s)")
            continue
        model.eval()
        P, P_tta, Y = [], [], []
        with torch.no_grad():
            for x, y in vl:
                x = x.to(device)
                P.append(predict(model, x, None).cpu())
                P_tta.append(predict(model, x, tta).cpu())
                Y.append(y)
        P, P_tta, Y = torch.cat(P), torch.cat(P_tta), torch.cat(Y)
        acc, acc_tta = (P.argmax(1) == Y).float().mean().item(), (P_tta.argmax(1) == Y).float().mean().item()
        log(f"  epoch {ep + 1}/{epochs} loss {loss.item():.3f} val_acc {acc:.4f} (tta {acc_tta:.4f}) ({time.time() - t0:.0f}s)")
        if acc > out["best_acc"]:
            out.update(best_acc=acc, best_epoch=ep + 1, best_state={k: v.detach().cpu().clone() for k, v in model.state_dict().items()})
        out.update(last_acc=acc, last_acc_tta=acc_tta, last_pred=P.argmax(1).numpy(), last_y=Y.numpy())
    out["last_state"] = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", choices=["breeds", "skin"], required=True)
    ap.add_argument("--arch", choices=list(ARCHS), default="efficientnet_b0")
    ap.add_argument("--cv", type=int, default=0, help="k-fold group CV on train+val instead of a single run")
    ap.add_argument("--full", action="store_true", help="train on train+val for the fixed epoch count, keep the last epoch")
    ap.add_argument("--epochs", type=int, help="override the task's default epoch count")
    args = ap.parse_args()
    if args.epochs:
        HPARAMS[args.task] = (args.epochs, *HPARAMS[args.task][1:])
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    d = ML / "data" / "processed" / args.task
    train_df, val_df = pd.read_csv(d / "train.csv"), pd.read_csv(d / "val.csv")
    classes = sorted(set(train_df.label) | set(val_df.label))
    print(f"{args.task} / {args.arch} on {device}: {len(train_df)} train, {len(val_df)} val, {len(classes)} classes, hparams {HPARAMS[args.task]}", flush=True)
    CKPT.mkdir(exist_ok=True)
    REPORTS.mkdir(exist_ok=True)

    if args.cv:
        from sklearn.metrics import confusion_matrix
        df = pd.concat([train_df, val_df], ignore_index=True)
        groups = df.group if "group" in df else df.path
        folds, cm = [], np.zeros((len(classes), len(classes)), dtype=int)
        for k, (tr, va) in enumerate(StratifiedGroupKFold(args.cv, shuffle=True, random_state=SEED).split(df, df.label, groups)):
            r = run(args.task, args.arch, df.iloc[tr], df.iloc[va], classes, device, log=lambda s: None)
            cm += confusion_matrix(r["last_y"], r["last_pred"], labels=range(len(classes)))
            folds.append({k2: r[k2] for k2 in ("last_acc", "last_acc_tta", "best_acc", "best_epoch")})
            print(f"fold {k + 1}: final-epoch acc {r['last_acc']:.4f} (tta {r['last_acc_tta']:.4f}); best {r['best_acc']:.4f} @ {r['best_epoch']}", flush=True)
        stat = lambda key: (float(np.mean([f[key] for f in folds])), float(np.std([f[key] for f in folds])))
        res = {"task": args.task, "arch": args.arch, "folds": args.cv, "hparams": HPARAMS[args.task], "classes": classes,
               "final_epoch_acc_mean_std": stat("last_acc"), "final_epoch_tta_acc_mean_std": stat("last_acc_tta"),
               "best_epoch_acc_mean_std": stat("best_acc"), "per_fold": folds,
               "final_epoch_confusion_rows_true_cols_pred": cm.tolist(),
               "note": "group k-fold over train+val; the test split is never used. Final-epoch numbers are the honest "
                       "ones (fixed schedule); best-epoch numbers peek at the fold's val set and are optimistic."}
        (REPORTS / f"{args.task}_{args.arch}_cv.json").write_text(json.dumps(res, indent=2))
        print(json.dumps({k: v for k, v in res.items() if k != "per_fold"}, indent=2))
    elif args.full:
        r = run(args.task, args.arch, pd.concat([train_df, val_df], ignore_index=True), None, classes, device)
        torch.save({"arch": args.arch, "classes": classes, "state_dict": r["last_state"], "val_acc": None, "epoch": HPARAMS[args.task][0]},
                   CKPT / f"{args.task}_{args.arch}.pt")
        print(f"trained on train+val for {HPARAMS[args.task][0]} epochs -> {CKPT / f'{args.task}_{args.arch}.pt'}")
    else:
        r = run(args.task, args.arch, train_df, val_df, classes, device)
        torch.save({"arch": args.arch, "classes": classes, "state_dict": r["best_state"], "val_acc": r["best_acc"], "epoch": r["best_epoch"]},
                   CKPT / f"{args.task}_{args.arch}.pt")
        print(f"best val_acc {r['best_acc']:.4f} at epoch {r['best_epoch']} -> {CKPT / f'{args.task}_{args.arch}.pt'}")
