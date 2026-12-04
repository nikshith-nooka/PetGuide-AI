# Data and model-weight licences

The repository's MIT licence (`LICENSE`) covers the app's source code. Training data and the
trained model files in `public/models/` carry their own terms. Full details, provenance and citations:
[`ml/DATASETS.md`](ml/DATASETS.md).

| files | trained on | terms |
|---|---|---|
| `public/models/breeds.onnx`, `breeds.json`, `breeds_hq.onnx`, `breeds_hq.json` | Oxford-IIIT Pet (CC BY-SA 4.0) + DINOv2 weights (Apache 2.0) | Distributed under **CC BY-SA 4.0** (see below). Attribution: Parkhi, Vedaldi, Zisserman & Jawahar, "Cats and Dogs", CVPR 2012. |
| `public/models/skin.onnx`, `skin.json` | sanjayS059/Pet_disease (card says MIT; mixed provenance) + DINOv2 weights (Apache 2.0) | Research and demo use. Some source images come from the web and from a textbook, and their licence cannot be verified, so we make no licence claim beyond the dataset card. |
| `public/models/symptoms.json`, `symptoms_v2.json` | karenwky/pet-health-symptoms-dataset (MIT, LLM-generated text) | MIT, with attribution to the dataset author. |

**ShareAlike.** CC BY-SA 4.0 requires adaptations of the dataset to be shared under the same licence. It is
not settled whether trained weights count as an adaptation. We take the cautious reading, so the breed model
files are CC BY-SA 4.0. If you redistribute or fine-tune them, keep that licence and the attribution above.
This does not extend to the app's code, which does not contain or derive from the images.

**Excluded data.** 137 multispectral frames in the skin dataset also appear in Mendeley Data 5dbht54kw7
(CC BY 4.0, Hwang et al. 2022, doi:10.17632/5dbht54kw7.1). They are excluded from training, so no shipped
model is trained on them.

None of the models is veterinary advice.
