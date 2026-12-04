"""Step 3b - train the symptom text classifiers and export them as plain JSON (no runtime dependencies).

    python ml/train_symptoms.py

Two files, both fit on train+val with C picked by stratified 5-fold CV on train+val (test untouched):

  public/models/symptoms.json     TF-IDF word 1-2 grams + logistic regression ("tfidf-logreg"); the format
                                  lib/symptomModel.ts already reads.
  public/models/symptoms_v2.json  TF-IDF word 1-2 grams + char_wb 2-5 grams + linear SVM ("tfidf-wordchar-svm"),
                                  the best dependency-free model in ml/reports/symptoms_compare.md. Decision
                                  scores become probabilities via softmax(score / temperature), the temperature
                                  fit on out-of-fold scores. Needs the char_wb features in the app (evaluate.py
                                  char_wb_ngrams - the same algorithm as scikit-learn).

The feature maths is re-implemented in numpy in evaluate.py and checked against scikit-learn here.
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import minimize_scalar
from scipy.sparse import hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.svm import LinearSVC

ML = Path(__file__).parent
D = ML / "data" / "processed" / "symptoms"
MODELS = ML.parent / "public" / "models"
SEED = 42

# Must match lib/symptomModel.ts: lowercase, tokens of 2+ word chars, unigrams + bigrams.
VEC_ARGS = dict(lowercase=True, token_pattern=r"(?u)\b\w\w+\b", ngram_range=(1, 2), min_df=2,
                sublinear_tf=True, max_features=6000)
CHAR_ARGS = dict(lowercase=True, analyzer="char_wb", ngram_range=(2, 5), min_df=2, sublinear_tf=True)
R = 5  # decimals kept in the JSON


def cv_acc(make, X, y):
    return float(np.mean([(make().fit(X[a], y[a]).predict(X[b]) == y[b]).mean()
                          for a, b in StratifiedKFold(5, shuffle=True, random_state=SEED).split(X, y)]))


def pick_C(make, X, y, grid):
    scores = {C: cv_acc(lambda: make(C), X, y) for C in grid}
    C = max(scores, key=scores.get)
    print({k: round(v, 4) for k, v in scores.items()}, "->", C)
    return C, scores[C]


def vec_json(v):
    return {"vocab": {t: int(i) for t, i in v.vocabulary_.items()}, "idf": [round(float(x), R) for x in v.idf_]}


if __name__ == "__main__":
    df = pd.concat([pd.read_csv(D / "train.csv"), pd.read_csv(D / "val.csv")], ignore_index=True)
    y = df.label.values
    MODELS.mkdir(parents=True, exist_ok=True)

    # 1) word TF-IDF + logistic regression (current app format)
    wv = TfidfVectorizer(**VEC_ARGS)
    Xw = wv.fit_transform(df.text)
    C, acc = pick_C(lambda C: LogisticRegression(C=C, max_iter=3000), Xw, y, (0.3, 1, 3, 10, 30))
    clf = LogisticRegression(C=C, max_iter=3000).fit(Xw, y)
    m1 = {"type": "tfidf-logreg", "C": C, "cv_acc": round(acc, 4), "classes": list(clf.classes_), **vec_json(wv),
          "coef": [[round(float(v), R) for v in row] for row in clf.coef_],
          "intercept": [round(float(v), R) for v in clf.intercept_]}
    (MODELS / "symptoms.json").write_text(json.dumps(m1, separators=(",", ":")))

    # 2) word + char_wb TF-IDF + linear SVM, temperature-scaled
    cv = TfidfVectorizer(**CHAR_ARGS)
    X = hstack([Xw, cv.fit_transform(df.text)]).tocsr()
    C, acc = pick_C(lambda C: LinearSVC(C=C), X, y, (0.03, 0.1, 0.3, 1, 3))
    svm = LinearSVC(C=C).fit(X, y)
    oof = cross_val_predict(LinearSVC(C=C), X, y, cv=StratifiedKFold(5, shuffle=True, random_state=SEED),
                            method="decision_function")
    yi = np.searchsorted(svm.classes_, y)

    def nll(t):
        z = oof / t
        z = z - z.max(1, keepdims=True)
        return float(-(z[np.arange(len(y)), yi] - np.log(np.exp(z).sum(1))).mean())

    T = float(minimize_scalar(nll, bounds=(0.01, 10), method="bounded").x)
    print(f"temperature {T:.4f} (out-of-fold NLL {nll(T):.4f} vs {nll(1.0):.4f} at T=1)")
    nw = len(wv.idf_)
    m2 = {"type": "tfidf-wordchar-svm", "C": C, "cv_acc": round(acc, 4), "classes": list(svm.classes_),
          "word": vec_json(wv), "char": {**vec_json(cv), "ngram_range": [2, 5], "analyzer": "char_wb"},
          "coef_word": [[round(float(v), R) for v in row[:nw]] for row in svm.coef_],
          "coef_char": [[round(float(v), R) for v in row[nw:]] for row in svm.coef_],
          "intercept": [round(float(v), R) for v in svm.intercept_], "temperature": round(T, R),
          "features": "x_word and x_char are each sublinear-tf * idf, L2-normalised separately; "
                      "score_k = coef_word[k].x_word + coef_char[k].x_char + intercept[k]; p = softmax(score / temperature)"}
    (MODELS / "symptoms_v2.json").write_text(json.dumps(m2, separators=(",", ":")))

    # the numpy re-implementation (what evaluate.py and the app compute) must match scikit-learn
    from evaluate import text_scores
    test = pd.read_csv(D / "test.csv").text
    ref2 = svm.decision_function(hstack([wv.transform(test), cv.transform(test)]).tocsr())
    ref1 = clf.decision_function(wv.transform(test))
    for name, m, ref in (("symptoms.json", m1, ref1), ("symptoms_v2.json", m2, ref2)):
        diff = float(np.abs(ref - text_scores(json.loads(json.dumps(m)), test)).max())
        assert diff < 1e-3, (name, diff)
        print(f"-> public/models/{name} ({(MODELS / name).stat().st_size / 1e3:.0f} kB); numpy vs sklearn max diff {diff:.1e}")
