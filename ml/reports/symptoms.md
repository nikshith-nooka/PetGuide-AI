# symptoms

Model: `tfidf-logreg`; test examples: 300

| metric | value |
|---|---|
| accuracy | 0.797 |
| top-3 accuracy | 0.970 |
| macro F1 | 0.796 |
| accuracy on Clinical Notes | 0.781 |
| accuracy on Owner Observation | 0.812 |

| class | precision | recall | F1 | n |
|---|---|---|---|---|
| Digestive Issues | 0.87 | 0.87 | 0.87 | 60 |
| Ear Infections | 0.85 | 0.75 | 0.80 | 60 |
| Mobility Problems | 0.82 | 0.88 | 0.85 | 60 |
| Parasites | 0.72 | 0.70 | 0.71 | 60 |
| Skin Irritations | 0.73 | 0.78 | 0.76 | 60 |

Confusion matrix (rows = true, cols = predicted, same order as the table):

```
 52   0   4   4   0
  1  45   3   5   6
  4   0  53   2   1
  2   5   1  42  10
  1   3   4   5  47
```
