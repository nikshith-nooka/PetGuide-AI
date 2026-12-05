# Datasets

Every model in `public/models/` is trained only on the three public datasets below. `ml/download_data.py`
fetches each from Hugging Face at a pinned commit, and `ml/preprocess.py` refuses to run unless every raw file
matches its SHA-256 in `ml/data_manifest.json`. Nothing is scraped, and no user data is used unless you
retrain with your own feedback export (see the README).

| task | source (pinned revision) | what it is | size used | licence |
|---|---|---|---|---|
| breeds | [timm/oxford-iiit-pet](https://huggingface.co/datasets/timm/oxford-iiit-pet) @ `089695c` (mirror of the [Oxford-IIIT Pet Dataset](https://www.robots.ox.ac.uk/~vgg/data/pets/)) | 37 cat and dog breeds, real photos | 7,349 (3,128 train / 552 val / 3,669 official test) | CC BY-SA 4.0; image copyright stays with the original owners |
| skin | [sanjayS059/Pet_disease](https://huggingface.co/datasets/sanjayS059/Pet_disease) @ `69ccaf4` | dog skin photos in 4 classes | 249 of 386 (149 train / 52 val / 48 test); 137 multispectral frames excluded (below) | MIT on the card (provenance caveats below) |
| symptoms | [karenwky/pet-health-symptoms-dataset](https://huggingface.co/datasets/karenwky/pet-health-symptoms-dataset) @ `601b30e` | 2,000 one-sentence symptom descriptions, 5 conditions | 2,000 (1,400 / 300 / 300) | MIT |

## Oxford-IIIT Pet (breeds)

- We keep the official test split untouched. The official trainval split is divided 85/15 (stratified, seed 42) into train and val.
- **Licence: CC BY-SA 4.0 ("ShareAlike").** The official page says: *"available to download for commercial/research purposes under a Creative Commons Attribution-ShareAlike 4.0 International License. The copyright remains with the original owners of the images."*
- **What ShareAlike means for our weights.** Whether trained weights count as an "adapted work" of the images is not settled law. We take the cautious reading:
  - `breeds.onnx`, `breeds_hq.onnx` and their JSON files are distributed under **CC BY-SA 4.0**, with attribution to Parkhi et al. (below).
  - Anyone redistributing or modifying those files should keep that licence and the attribution.
  - The app's source code is not derived from the images, so it keeps the repository's own licence.
  - The backbones carry their own licences. DINOv2 weights are Apache 2.0 (facebookresearch/dinov2); timm is Apache 2.0.
- Known property of the benchmark: `ml/check_data.py` finds 21 test/train and 3 test/val image pairs at pHash distance 4 or less, i.e. near-duplicate photos across the official split. We do not alter the official split, so our numbers stay comparable with published ones. The count is reported in `ml/reports/data_checks.md`.
- Citation:
  ```bibtex
  @InProceedings{parkhi12a,
    author    = "Omkar M. Parkhi and Andrea Vedaldi and Andrew Zisserman and C. V. Jawahar",
    title     = "Cats and Dogs",
    booktitle = "IEEE Conference on Computer Vision and Pattern Recognition",
    year      = "2012" }
  ```

## Pet_disease (skin)

- Four classes: `Bacterial_dermatosis`, `Fungal_infections`, `Healthy`, `Hypersensitivity_allergic_dermatosis`. The card says only `license: mit`.
- **Provenance is mixed, and the MIT tag cannot cover all of it.** We checked by SHA-256 and by file names:
  - **138 images** are byte-identical to the CC BY 4.0 Mendeley dataset [5dbht54kw7](https://data.mendeley.com/datasets/5dbht54kw7) (Hwang et al., 2022, DOI 10.17632/5dbht54kw7.1). These are colour-banded frames from a multispectral imaging device, taken in a clinic with owner consent. The licence requires attribution (citation below).
  - **About 126 files** are Roboflow exports (`*.rf.<hash>.jpg`), i.e. augmented copies of fewer source photos.
  - **46 Hypersensitivity images** are named `B9781416056638…`, which looks like an ISBN for a published veterinary dermatology textbook. Other files have names from veterinary blog posts.
  - We cannot verify a licence for these, so treat the skin model as research/demo use only.
- Cleaning in `ml/preprocess.py`:
  1. Exact duplicates are dropped (md5).
  2. **137 multispectral frames are excluded.** `tinted()` in preprocess.py detects them by the flat colour bars on both edges. Separately, a hash comparison found 138 files byte-identical to the Mendeley set. The two lists were not reconciled file by file, and a visual check of the detector found about 2 false positives (ordinary photos on a blue background). A phone camera never produces these images. They come in families of one frame in about 10 colour bands, which perceptual hashing cannot link, so they leak across splits. They also sit mostly in Fungal and Healthy, so a model can score on them by colour band alone. The list is written to `data/processed/skin/excluded_tinted.csv`. `ml/skin_extra_data.py` measured whether adding them back to training helps. It does not: photo-only nested CV drops from 0.631 +- 0.018 to 0.608 +- 0.062 (DINOv2-L features, `ml/reports/skin_extra_data.json`).
  3. Roboflow copies of the same source photo share a group, and images within pHash Hamming distance 4 are merged into one group.
  4. A stratified **group** split 60/20/20 follows, so no source photo appears in two splits.
- The result is 249 photos from 162 source groups. `ml/check_data.py` flags 4 files whose original names suggest a different class from their folder. They are kept as labelled and listed in `ml/reports/data_checks.md`.
- Other data we looked at and did **not** add:
  - The Kaggle "Dog's skin diseases" set and its Hugging Face re-uploads (shrayyyy/vet-derm-dataset and clones, ramoncg/guicon techchallenge). They are a re-exported superset of Pet_disease: 364 of 387 file stems match, so adding them would leak test images. They contain the same scraped and textbook images, so their "Apache-2.0"/"MIT" tags cannot be verified.
  - MediPaw-SkinDerm6 (IEEE DataPort): subscription only, unknown source.
  - Roboflow Universe projects: licences could not be verified.
  - The rest of the Mendeley set (about 800 more multispectral frames, CC BY 4.0): same image type as the excluded frames, and its label file lists only 62 of 95 dogs. Adding the 137 frames we already have lowered CV (above), so we did not download the rest.
- Citation for the multispectral frames:
  Hwang, S., et al. (2022). *Classification of pet dog skin diseases using deep learning with images captured from multispectral imaging device.* Mendeley Data, V1. doi:10.17632/5dbht54kw7.1 (CC BY 4.0).

## Pet Health Symptoms (symptoms)

- **Synthetic text.** The card says all 2,000 sentences were *generated by Gemini 2.5 Pro Experimental*. About half are "Owner Observation" and half "Clinical Notes".
- Accuracy on this set measures how well a model separates one LLM's phrasing of five conditions. It does **not** measure how well it reads real owners' descriptions. The app treats the symptom model as a hint and pairs it with rule-based red-flag checks.
- Split: exact-duplicate sentences dropped (there were none), then stratified 70/15/15 (seed 42). `ml/check_data.py` finds no identical sentences across splits and one near-identical pair (TF-IDF cosine at least 0.9) inside test.
- Licence: MIT. Citation: karenwky, *Pet Health Symptoms Dataset*, Hugging Face, 2025, https://huggingface.co/datasets/karenwky/pet-health-symptoms-dataset

## Pretrained weights used

| model | used for | licence |
|---|---|---|
| DINOv2 ViT-S/14, ViT-B/14, ViT-L/14, ViT-g/14 (`timm`, `*.lvd142m`) | image features | Apache 2.0 |
| OpenAI CLIP ViT-L/14@336 (`timm`, `.openai`) | image features (comparison only, not shipped) | MIT |
| torchvision ImageNet CNNs (EfficientNet, MobileNetV3, ConvNeXt) | fine-tuned baselines | BSD-3-Clause (torchvision) |
| sentence-transformers/all-MiniLM-L6-v2 | symptom comparison only, not shipped | Apache 2.0 |

**Note on DINOv2 and Oxford-IIIT Pet.** DINOv2's LVD-142M pretraining set was built partly by retrieving web
images similar to benchmark training sets, Oxford-IIIT Pet among them (Oquab et al. 2023, Table 18: Pets is
marked "retrieving pretraining data" and "eval"). The authors also removed near-duplicates of the train and
test images of every evaluation set (Sec. 3 and Appendix A). So the published DINOv2 linear-probe numbers and
ours share this property and compare like for like. It does mean the breed backbone has seen web photos that
look like Oxford pets, so expect lower accuracy on unusual photos than the test score suggests.
