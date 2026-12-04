# symptoms

Model: `tfidf-logreg`; test examples: 300

| metric | value |
|---|---|
| accuracy | 0.773 |
| top-3 accuracy | 0.960 |
| macro F1 | 0.774 |
| accuracy on Clinical Notes | 0.768 |
| accuracy on Owner Observation | 0.778 |

| class | precision | recall | F1 | n |
|---|---|---|---|---|
| Digestive Issues | 0.78 | 0.82 | 0.80 | 60 |
| Ear Infections | 0.85 | 0.75 | 0.80 | 60 |
| Mobility Problems | 0.84 | 0.85 | 0.84 | 60 |
| Parasites | 0.72 | 0.72 | 0.72 | 60 |
| Skin Irritations | 0.70 | 0.73 | 0.72 | 60 |

Confusion matrix (rows = true, cols = predicted, same order as the table):

```
 49   0   4   6   1
  3  45   3   3   6
  6   0  51   2   1
  2   4   0  43  11
  3   4   3   6  44
```
