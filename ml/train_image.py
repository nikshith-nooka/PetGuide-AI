"""Step 3a - train the image models (breeds and skin) by fine-tuning an ImageNet-pretrained CNN.

    python ml/train_image.py --task breeds --arch convnext_tiny
    python ml/train_image.py --task skin --arch efficientnet_b0 --cv 5   # group k-fold CV on train+val only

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
    extra = [T.RandomVerticalFlip(), T.RandomRotation(20)] if task == "skin" else []  # lesions have no "up"
    return T.Compose([
        T.RandomResizedCrop(SIZE, scale=(0.35 if task == "skin" else 0.5, 1.0)),
        T.RandomHorizontalFlip(),
        *extra,
        T.ColorJitter(0.3, 0.3, 0.3, 0.03),
        T.ToTensor(),
        T.Normalize(MEAN, STD),
        T.RandomErasing(p=0.25),
    ])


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


def run(task, arch, train_df, val_df, classes, epochs, device, log=print):
    torch.manual_seed(SEED)
    model = build(arch, len(classes)).to(device)
    loader = lambda df, tf, shuffle: torch.utils.data.DataLoader(
        Images(df, classes, tf), batch_size=32, shuffle=shuffle, num_workers=4, persistent_workers=True)
    tl, vl = loader(train_df, train_transform(task), True), loader(val_df, eval_transform, False)

    # inverse-frequency class weights (matters for skin; ~uniform for breeds)
    counts = train_df.label.value_counts().reindex(classes).fillna(0).values + 1
    w = torch.tensor(counts.sum() / (len(classes) * counts), dtype=torch.float32, device=device)
    loss_fn = nn.CrossEntropyLoss(weight=w, label_smoothing=0.1)

    _, _, (seq, idx) = ARCHS[arch]
    head_params = list(getattr(model, seq)[idx].parameters())
    head_ids = {id(p) for p in head_params}
    body = [p for p in model.parameters() if id(p) not in head_ids]
    opt = torch.optim.AdamW([{"params": body, "lr": 2e-4}, {"params": head_params, "lr": 2e-3}], weight_decay=0.05)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=[2e-4, 2e-3], total_steps=epochs * len(tl), pct_start=0.15)

    best = (-1.0, None, 0)
    for ep in range(epochs):
        t0 = time.time()
        model.train()
        for x, y in tl:
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            loss = loss_fn(model(x), y)
            loss.backward()
            opt.step()
            sched.step()
        model.eval()
        correct = 0
        with torch.no_grad():
            for x, y in vl:
                correct += (model(x.to(device)).argmax(1).cpu() == y).sum().item()
        acc = correct / len(val_df)
        log(f"  epoch {ep + 1}/{epochs} loss {loss.item():.3f} val_acc {acc:.4f} ({time.time() - t0:.0f}s)")
        if acc > best[0]:
            best = (acc, {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}, ep + 1)
    return best


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", choices=["breeds", "skin"], required=True)
    ap.add_argument("--arch", choices=list(ARCHS), default="efficientnet_b0")
    ap.add_argument("--epochs", type=int, default=None)
    ap.add_argument("--cv", type=int, default=0, help="k-fold group CV on train+val instead of a single run")
    args = ap.parse_args()
    epochs = args.epochs or (12 if args.task == "breeds" else 25)
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    d = ML / "data" / "processed" / args.task
    train_df, val_df = pd.read_csv(d / "train.csv"), pd.read_csv(d / "val.csv")
    classes = sorted(set(train_df.label) | set(val_df.label))
    print(f"{args.task} / {args.arch} on {device}: {len(train_df)} train, {len(val_df)} val, {len(classes)} classes")

    if args.cv:
        df = pd.concat([train_df, val_df], ignore_index=True)
        groups = df.group if "group" in df else df.path
        accs = []
        for k, (tr, va) in enumerate(StratifiedGroupKFold(args.cv, shuffle=True, random_state=SEED).split(df, df.label, groups)):
            acc, _, ep = run(args.task, args.arch, df.iloc[tr], df.iloc[va], classes, epochs, device, log=lambda s: None)
            print(f"fold {k + 1}: best val_acc {acc:.4f} at epoch {ep}")
            accs.append(acc)
        res = {"task": args.task, "arch": args.arch, "folds": args.cv, "epochs": epochs,
               "acc_mean": float(np.mean(accs)), "acc_std": float(np.std(accs)), "fold_accs": accs,
               "note": "best-epoch val accuracy per fold, so slightly optimistic; the held-out test split is not used"}
        REPORTS.mkdir(exist_ok=True)
        (REPORTS / f"{args.task}_{args.arch}_cv.json").write_text(json.dumps(res, indent=2))
        print(json.dumps(res, indent=2))
    else:
        acc, state, ep = run(args.task, args.arch, train_df, val_df, classes, epochs, device)
        CKPT.mkdir(exist_ok=True)
        torch.save({"arch": args.arch, "classes": classes, "state_dict": state, "val_acc": acc, "epoch": ep},
                   CKPT / f"{args.task}_{args.arch}.pt")
        print(f"best val_acc {acc:.4f} at epoch {ep} -> {CKPT / f'{args.task}_{args.arch}.pt'}")
