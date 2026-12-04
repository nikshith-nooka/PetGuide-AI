"""Step 3b - train the symptom text classifier: TF-IDF (word 1-2 grams) + multinomial logistic regression.

    python ml/train_symptoms.py

C is picked on the val split. The final model is exported as plain JSON (vocab, idf, coef, intercept)
to public/models/symptoms.json so services/symptomModel.ts can run it with zero dependencies.
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

ML = Path(__file__).parent
D = ML / "data" / "processed" / "symptoms"
OUT = ML.parent / "public" / "models" / "symptoms.json"

# Must match services/symptomModel.ts: lowercase, tokens of 2+ word chars, unigrams + bigrams.
VEC_ARGS = dict(lowercase=True, token_pattern=r"(?u)\b\w\w+\b", ngram_range=(1, 2), min_df=2,
                sublinear_tf=True, max_features=6000)


def fit(train, C):
    vec = TfidfVectorizer(**VEC_ARGS)
    X = vec.fit_transform(train.text)
    clf = LogisticRegression(C=C, max_iter=3000)
    clf.fit(X, train.label)
    return vec, clf


if __name__ == "__main__":
    train, val = pd.read_csv(D / "train.csv"), pd.read_csv(D / "val.csv")
    scores = {}
    for C in (0.3, 1, 3, 10, 30):
        vec, clf = fit(train, C)
        scores[C] = (clf.predict(vec.transform(val.text)) == val.label).mean()
        print(f"C={C:<5} val_acc {scores[C]:.4f}")
    C = max(scores, key=scores.get)
    vec, clf = fit(train, C)
    vocab = {t: int(i) for t, i in vec.vocabulary_.items()}
    model = {
        "type": "tfidf-logreg",
        "C": C,
        "val_acc": round(float(scores[C]), 4),
        "classes": list(clf.classes_),
        "vocab": vocab,
        "idf": [round(float(v), 5) for v in vec.idf_],
        "coef": [[round(float(v), 5) for v in row] for row in clf.coef_],
        "intercept": [round(float(v), 5) for v in clf.intercept_],
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(model, separators=(",", ":")))
    print(f"chose C={C}; {len(vocab)} features -> {OUT} ({OUT.stat().st_size / 1e3:.0f} kB)")
