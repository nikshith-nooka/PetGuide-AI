"""Writes ml/metrics.json: each shipped model's test score next to a majority-class baseline and the stronger
baselines already trained (ml/reports/). Standard library only; reads the reports, trains nothing.
The majority-class baseline always predicts the most common class in the TRAIN split (first one on a tie, as
scikit-learn's DummyClassifier does) and is scored on the test split. Usage: python3 ml/metrics.py"""
import json, re
from pathlib import Path

R = Path(__file__).parent / 'reports'
report = lambda name: json.loads((R / f'{name}.json').read_text())


def train_counts(section: str) -> dict:
    """The 'train' column of a split table in data_report.md (## breeds / ## skin / ## symptoms)."""
    text = (R / 'data_report.md').read_text()
    block = text.split(f'## {section}\n', 1)[1].split('```')[1]
    rows = [l.split() for l in block.strip().splitlines()[2:]]
    return {' '.join(r[:-3]): int(r[-3]) for r in rows}


def majority(section: str, shipped: dict) -> dict:
    counts = train_counts(section)
    cls = max(counts, key=counts.get)  # first max in table order
    support = {k: v['support'] for k, v in shipped['per_class'].items() if isinstance(v, dict) and 'support' in v}
    key = next(k for k in support if k.lower().replace(' ', '_') == cls.lower().replace(' ', '_'))
    return {'predicts': cls, 'accuracy': round(support[key] / shipped['n_test'], 4)}


def row(section, shipped_name, stronger):
    s = report(shipped_name)
    return {'model': s['model'], 'report': f'ml/reports/{shipped_name}.json', 'n_test': s['n_test'],
            'accuracy': s['accuracy'], 'macro_f1': s['macro_f1'],
            'majority_baseline': majority(section, s),
            'stronger_baselines': [{'model': report(n)['model'], 'report': f'ml/reports/{n}.json',
                                    'accuracy': report(n)['accuracy']} for n in stronger]}


metrics = {
    'note': 'Test-split accuracy. Majority baseline = most common train class, scored on test. '
            'The symptom data is text written by a language model (karenwky/pet-health-symptoms-dataset).',
    'breeds': row('breeds', 'breeds', ['breeds_efficientnet_b0', 'breeds_mobilenet_v3_large']),
    'skin': row('skin', 'skin', []),
    'symptoms': row('symptoms', 'symptoms_v2', ['symptoms']),
}
metrics['skin']['stronger_baselines_note'] = ('Other backbones were compared only by cross-validation on train+val '
                                              '(ml/reports/skin_*_cv.json), never on the test split.')
(Path(__file__).parent / 'metrics.json').write_text(json.dumps(metrics, indent=2) + '\n')
for k in ('breeds', 'skin', 'symptoms'):
    m = metrics[k]
    print(k, m['accuracy'], 'majority', m['majority_baseline'], [b['accuracy'] for b in m['stronger_baselines']])
