# Model card: skin

| | |
|---|---|
| files | `public/models/skin.{onnx,json}` |
| architecture | DINOv2 ViT-B/14 (frozen) + linear head |
| input | 224 x 224 RGB, centre crop 0.875 of the short side, ImageNet mean/std |
| quantisation | 4-bit weight-only (MatMulNBits, block 32), fp32 head |
| size | 56.4 MB |
| classes | Bacterial_dermatosis, Fungal_infections, Healthy, Hypersensitivity_allergic_dermatosis |
| nested group 5-fold CV (train+val, 201 photos) | **0.642 +- 0.054** |
| test accuracy (48 photos, ONNX file) | **0.729** (top-3 0.958, macro F1 0.722); fp32 probe 0.750 |
| latency (onnxruntime-web WASM, 1 thread, desktop) | 909 ms median (previous ConvNeXt-T int8: about 210 ms, measured on a busy machine) |

## Intended use

The model gives a rough first look at a close-up photo of a dog's skin. The app shows its top classes with
probabilities, and says "not sure" below 0.55 (on test, 77% of photos were answered, and 0.757 of those were
correct). It is **not a diagnosis**. Bacterial, fungal and allergic skin disease look alike in photos, and
vets tell them apart with cytology, skin scrapings, cultures or trial diets. Anything spreading, painful,
bleeding or affecting a lethargic pet needs a vet.

## Data

[sanjayS059/Pet_disease](https://huggingface.co/datasets/sanjayS059/Pet_disease), after cleaning
(`ml/preprocess.py`, `ml/DATASETS.md`):
- 249 photos from 162 source groups.
- Group-aware 60/20/20 split: 149 train / 52 val / 48 test.
- 137 multispectral frames (also in Mendeley 5dbht54kw7, CC BY 4.0) are excluded. They are not phone
  photos, and they leak across splits in families of tinted copies.
- Roboflow copies and pHash near-duplicates share a group.
- The licence of part of the source data cannot be verified (see DATASETS.md).

## Model selection (test unused until the choice was frozen)

All numbers are nested group 5-fold CV over train+val, from `ml/reports/probe_skin_selection.json` and
`skin_*_cv.json`. For the probes, C is chosen inside each outer fold. Training uses 8 rotation/flip views per
photo. The CNNs use a fixed recipe (30 epochs, final epoch scored) on the same folds.

| candidate | params | CV accuracy | test (after freezing) |
|---|---|---|---|
| fine-tuned EfficientNet-B0 | 5 M | 0.585 +- 0.046 | not run |
| fine-tuned ConvNeXt-T | 28 M | 0.609 +- 0.071 | not run |
| DINOv2 ViT-S/14 probe | 22 M | 0.606 +- 0.034 | 0.771 |
| **DINOv2 ViT-B/14 probe (shipped)** | 86 M | **0.642 +- 0.054** | 0.750 (int4 file: 0.729) |
| DINOv2 ViT-B/14 @448 probe | 86 M | 0.630 +- 0.049 | 0.771 |
| DINOv2 ViT-L/14 probe | 304 M | 0.631 +- 0.018 | 0.729 |
| DINOv2 ViT-L/14 @448 probe | 304 M | 0.673 +- 0.020 | 0.813 |
| CLIP ViT-L/14@336 probe | 304 M | 0.664 +- 0.040 | 0.896 |
| DINOv2 ViT-g/14 probe | 1.1 B | 0.670 +- 0.067 | 0.708 |

- **Why B ships.** The best CV model is DINOv2-L@448, at 0.673. But a 304 M-parameter model does not fit
  under GitHub's 95 MB file limit even at 4 bits (about 150 MB). Among models that fit, B has the best CV.
  The differences between all probes are within about one standard deviation.
- **Test is 48 photos.** One photo is 2.1 points, so test scores swing a lot. For example, CLIP-L's 0.896
  test score sits far above its 0.664 CV. We did not switch models after seeing test. The CV numbers are the
  better guide.
- **Probes vs fine-tuning.** Frozen-feature probes beat fine-tuned CNNs on these folds (0.64 vs 0.59-0.61).
  This fits 149 training photos being too few to fine-tune 5-28 M parameters well.
- **Extra data.** Adding the 137 multispectral frames back to training lowers photo-only CV, from
  0.631 +- 0.018 to 0.608 +- 0.062 (DINOv2-L, `ml/reports/skin_extra_data.json`). So they, and the rest
  of that multispectral dataset, stay out.
- **Old model.** The previous shipped model (ConvNeXt-T, val 0.43 on the old split) is replaced.

## Test results for the shipped file (`ml/reports/skin.md`)

| class | recall | n |
|---|---|---|
| Bacterial_dermatosis | 0.56 | 9 |
| Fungal_infections | 0.47 | 15 |
| Healthy | 1.00 | 9 |
| Hypersensitivity_allergic_dermatosis | 0.93 | 15 |

Most errors are between the three disease classes. Fungal is the weakest class: it is often predicted as
bacterial or allergic.

## Limitations

- The dataset is tiny. Expect accuracy anywhere from about 0.55 to 0.75 on new photos, and lower on photos
  unlike the dataset.
- **Healthy recall of 1.00 is probably a shortcut.** Many "Healthy" images are whole-dog photos, while the
  disease classes are close-ups. So the model may answer "is this a close-up?" rather than "is the skin
  healthy?". A close-up of healthy skin may not be called Healthy.
- Almost all training photos are of dogs; cats are essentially unrepresented. Lighting, fur colour and skin tone are not balanced or
  documented in the source data.
- Four images carry file names that suggest a different class than their label (`ml/reports/data_checks.md`).

## Licence

Research and demo use only (see [`LICENSE-DATA.md`](../../LICENSE-DATA.md)). The backbone weights (DINOv2)
are Apache 2.0.
