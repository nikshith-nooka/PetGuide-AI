# Model card: breeds (default) and breeds_hq (optional high-accuracy)

| | `breeds` (default) | `breeds_hq` (optional) |
|---|---|---|
| files | `public/models/breeds.{onnx,json}` | `public/models/breeds_hq.{onnx,json}` |
| architecture | DINOv2 ViT-S/14 (frozen) + linear head | DINOv2 ViT-B/14 (frozen) + linear head |
| input | 224 x 224 RGB, centre crop 0.875 of the short side, ImageNet mean/std | same |
| quantisation | int8 dynamic (backbone MatMuls), fp32 head | 4-bit weight-only (MatMulNBits, block 32), fp32 head |
| size | 23.3 MB | 56.6 MB |
| test accuracy (3,669 official test images, ONNX file) | **0.946** (top-3 0.994, macro F1 0.945) | **0.952** (top-3 0.997, macro F1 0.952) |
| latency (onnxruntime-web WASM, 1 thread, desktop) | 229 ms median (previous EfficientNet-B0: 28 ms) | 899 ms median |

## Intended use

The model suggests a breed from a photo of a cat or dog in the app's profile builder. The user confirms or
corrects the suggestion. Below a top-1 probability of 0.45 the app says it is not sure. The model is not for
pedigree, ownership or legal decisions, and it is not veterinary advice.

## Training data

Oxford-IIIT Pet: 37 breeds (12 cat, 25 dog), CC BY-SA 4.0. The official trainval split (3,680 images) is
split 85/15 into train and val. The official test split (3,669 images) is used once, at the end. Details:
[`ml/DATASETS.md`](../DATASETS.md).

## Training procedure

- Image features come from the frozen backbone: the CLS token concatenated with the mean of the patch
  tokens, which is DINOv2's linear-evaluation feature. Training views are the original image and its
  horizontal flip.
- The head is a standardised multinomial logistic regression. Its L2 strength C was chosen on val from
  {0.001 ... 3}; C = 0.01 for both models.
- After selection the head was refit on train+val and the standardisation was folded into the linear layer.
- Export is one ONNX graph (backbone + head). ONNX fp32 matches PyTorch to 3e-5 on val images.
- The quantised file agrees with fp32 on 100% (S) / 99.8% (B) of val images. Plain int8 broke ViT-B (31%
  agreement, because of DINOv2's outlier activation channels), so B ships with 4-bit weights and fp32
  activations.
- Code: `ml/probe.py`. Reproduce: `bash ml/run_pipeline.sh`.

## Evaluation

Selection used val only (`ml/reports/probe_breeds_selection.json`). Every candidate was then scored once on
test (`ml/reports/probe_breeds_test.json`), and the shipped files were scored again as ONNX by
`ml/evaluate.py` (`ml/reports/breeds.md`, `breeds_hq.md`).

| backbone (fp32 probe) | val acc | test acc | test mean per-class | published linear probe (same backbone) |
|---|---|---|---|---|
| DINOv2 ViT-S/14 | 0.958 | 0.947 | 0.946 | 95.1 (Oquab et al. 2023, Table 8) |
| DINOv2 ViT-B/14 | 0.969 | 0.957 | 0.957 | 96.2 |
| DINOv2 ViT-L/14 | 0.973 | 0.960 | 0.959 | 96.6 |
| DINOv2 ViT-g/14 | 0.973 | 0.964 | 0.963 | 96.7 |
| CLIP ViT-L/14@336 | 0.960 | 0.943 | 0.943 | 95.1 (Radford et al. 2021, Table 10) |

Our probes land 0.4-0.8 points below the published ones for the same backbones. We did not tune further after
seeing test. Likely reasons: the papers tune on the full trainval and use their own crop and feature
recipes, and we fit on 3,680 images with flip views only.

Hardest classes for `breeds`, by test recall:
- Staffordshire bull terrier: 0.70
- American pit bull terrier: 0.74
- Ragdoll: 0.81 (confused with Birman)
- Egyptian Mau: 0.86 (confused with Bengal)

These are the visually closest pairs in the dataset.

## Limitations

- The model knows only 37 breeds. Mixed breeds and other breeds are forced into one of them; the "not sure"
  threshold catches some of these, not all.
- Oxford-IIIT photos are mostly well-lit pet portraits. Expect lower accuracy on blurry, dark or partial
  photos.
- 21 test images have a near-duplicate in train (pHash <= 4, `ml/reports/data_checks.md`). This is a
  property of the official split.
- DINOv2's pretraining data was partly retrieved using Pets training images, as a seed (see `ml/DATASETS.md`).
- `evaluate.py` resizes with PIL bilinear; the browser uses canvas smoothing. The difference was not
  measured.

## Licence

CC BY-SA 4.0. See [`LICENSE-DATA.md`](../../LICENSE-DATA.md).
