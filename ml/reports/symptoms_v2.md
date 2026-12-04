# symptoms_v2

Model: `tfidf-wordchar-svm`; test examples: 300

| metric | value |
|---|---|
| accuracy | 0.833 |
| top-3 accuracy | 0.973 |
| macro F1 | 0.831 |
| accuracy on Clinical Notes | 0.854 |
| accuracy on Owner Observation | 0.812 |

| class | precision | recall | F1 | n |
|---|---|---|---|---|
| Digestive Issues | 0.84 | 0.93 | 0.88 | 60 |
| Ear Infections | 0.84 | 0.78 | 0.81 | 60 |
| Mobility Problems | 0.89 | 0.92 | 0.90 | 60 |
| Parasites | 0.84 | 0.68 | 0.75 | 60 |
| Skin Irritations | 0.77 | 0.85 | 0.81 | 60 |

Confusion matrix (rows = true, cols = predicted, same order as the table):

```
 56   1   2   1   0
  1  47   3   4   5
  4   0  55   0   1
  5   5   0  41   9
  1   3   2   3  51
```
