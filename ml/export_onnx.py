"""Step 5 - export a trained checkpoint to ONNX for onnxruntime-web, and prove the export is faithful.

    python ml/export_onnx.py --task breeds --arch convnext_tiny [--quantize]

Writes public/models/<task>.onnx and public/models/<task>.json (classes + preprocessing contract + the
"unsure" threshold the app uses). Checks ONNX vs PyTorch logits on real val images with onnxruntime;
fails loudly if they disagree. --quantize applies int8 dynamic quantisation to MatMul/Gemm weights only
(convolutions stay fp32) - accuracy of the quantised file is then measured by evaluate.py.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
import pandas as pd
import torch
from PIL import Image

from train_image import CROP, MEAN, ML, SIZE, STD, build, eval_transform

MODELS = ML.parent / "public" / "models"
UNSURE_BELOW = {"breeds": 0.45, "skin": 0.55}  # top-1 probability under this -> the app says "not sure"


def check(onnx_path, model, task, n=16, atol=1e-3):
    df = pd.read_csv(ML / "data" / "processed" / task / "val.csv").sample(n, random_state=0)
    x = torch.stack([eval_transform(Image.open(ML / p)) for p in df.path])
    with torch.no_grad():
        ref = model(x).numpy()
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    out = sess.run(None, {"input": x.numpy()})[0]
    diff = float(np.abs(out - ref).max())
    agree = float((out.argmax(1) == ref.argmax(1)).mean())
    print(f"{onnx_path.name}: max |onnx - torch| = {diff:.2e}, top-1 agreement {agree:.0%} on {n} val images")
    return diff, agree


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", choices=["breeds", "skin"], required=True)
    ap.add_argument("--arch", required=True)
    ap.add_argument("--quantize", action="store_true")
    args = ap.parse_args()

    ck = torch.load(ML / "checkpoints" / f"{args.task}_{args.arch}.pt", map_location="cpu")
    model = build(ck["arch"], len(ck["classes"]), pretrained=False)
    model.load_state_dict(ck["state_dict"])
    model.eval()

    MODELS.mkdir(parents=True, exist_ok=True)
    out = MODELS / f"{args.task}.onnx"
    torch.onnx.export(model, torch.randn(1, 3, SIZE, SIZE), str(out), dynamo=False, opset_version=17,
                      input_names=["input"], output_names=["logits"],
                      dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}})
    diff, agree = check(out, model, args.task)
    assert diff < 1e-3 and agree == 1.0, "fp32 ONNX export does not match PyTorch"

    if args.quantize:
        from onnxruntime.quantization import QuantType, quantize_dynamic
        tmp = out.with_suffix(".fp32.onnx")
        out.rename(tmp)
        quantize_dynamic(str(tmp), str(out), weight_type=QuantType.QInt8, op_types_to_quantize=["MatMul", "Gemm"])
        tmp.unlink()
        _, agree = check(out, model, args.task)  # numbers will drift; evaluate.py measures the real cost

    meta = {"task": args.task, "arch": ck["arch"], "classes": ck["classes"], "input": [1, 3, SIZE, SIZE],
            "crop": CROP, "mean": MEAN, "std": STD, "unsure_below": UNSURE_BELOW[args.task],
            "quantized": args.quantize, "val_acc": round(ck["val_acc"], 4)}
    (MODELS / f"{args.task}.json").write_text(json.dumps(meta, indent=1))
    print(f"-> {out} ({out.stat().st_size / 1e6:.1f} MB)")
