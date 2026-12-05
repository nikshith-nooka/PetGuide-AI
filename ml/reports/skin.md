# skin

Model: `dinov2_vitb14+linear` (int4w); test examples: 48

| metric | value |
|---|---|
| accuracy | 0.729 |
| top-3 accuracy | 0.958 |
| macro F1 | 0.722 |
| answered (top-1 prob >= 0.55) | 77.1% |
| accuracy when answered | 0.757 |

| class | precision | recall | F1 | n |
|---|---|---|---|---|
| Bacterial_dermatosis | 0.56 | 0.56 | 0.56 | 9 |
| Fungal_infections | 0.88 | 0.47 | 0.61 | 15 |
| Healthy | 0.90 | 1.00 | 0.95 | 9 |
| Hypersensitivity_allergic_dermatosis | 0.67 | 0.93 | 0.78 | 15 |

Confusion matrix (rows = true, cols = predicted, same order as the table):

```
  5   0   0   4
  4   7   1   3
  0   0   9   0
  0   1   0  14
```
