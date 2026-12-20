import METRICS from '../ml/metrics.json';
import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { DownloadIcon } from './icons/ActionIcons';
import { ChartIcon } from './icons/ShellIcons';
import { clearFeedback, exportFeedbackCsv, exportFeedbackJson, getFeedback } from '../lib/store';
import { breedById } from '../data/breeds';
import { SKIN_CARE } from '../data/skinCare';
import { PageHeader, Card, ConfidenceRing, ConfirmDialog, useToast } from './ui';
import { restore } from '../lib/db';
import { BreedModelToggle, useBreedModel } from './BreedModelToggle';

interface DataAndModelProps {
  onBack: () => void;
}

interface TestReport {
  n_test: number;
  accuracy: number;
  top3_accuracy: number;
  macro_f1: number;
  confusion_matrix: { labels: string[]; rows_true_cols_pred: number[][] };
  recall: Record<string, number>;
}

interface ModelInfo {
  arch?: string;
  type?: string;
  classes: string[];
  quantized?: boolean | string;
  test_accuracy?: number;
  test?: TestReport;
  /** Optional comparison rows written by the training scripts, e.g. one per backbone. Rendered generically. */
  benchmark?: Record<string, unknown>[];
}

const TASKS = [
  { task: 'breed', model: 'breeds', title: 'Breed', what: 'Photo of a cat or dog → one of 37 breeds' },
  { task: 'skin', model: 'skin', title: 'Skin', what: 'Close-up photo → one of 4 skin conditions' },
  { task: 'symptom', model: 'symptoms', title: 'Symptoms', what: 'Written description → one of 5 problem areas. Trained on synthetic text written by a language model, not real owners\' words' },
] as const;

const pretty = (label: string) => breedById(label)?.name ?? SKIN_CARE[label]?.name.replace(/^Possible /, '') ?? label;
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const cellText = (v: unknown) => typeof v === 'number' ? (Number.isInteger(v) ? v.toLocaleString() : v.toFixed(Math.abs(v) < 10 ? 3 : 1)) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
const titleCase = (k: string) => k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

const Benchmark: React.FC<{ rows: Record<string, unknown>[] }> = ({ rows }) => {
  const keys = [...new Set(rows.flatMap(r => Object.keys(r)))];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-slate-500"><tr>{keys.map(k => <th key={k} className="py-2 pr-4 font-medium whitespace-nowrap">{titleCase(k)}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-slate-200">
              {keys.map(k => <td key={k} className={`py-2 pr-4 text-slate-700 ${typeof r[k] === 'number' ? 'tabular-nums' : ''}`}>{cellText(r[k])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const Stat: React.FC<{ label: string; value: string; hint?: string }> = ({ label, value, hint }) => (
  <div>
    <p className="text-sm text-slate-500">{label}</p>
    <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{value}</p>
    {hint && <p className="text-xs text-slate-500">{hint}</p>}
  </div>
);

/** Row-normalised confusion heatmap. Small matrices get labels and counts; large ones are a compact grid. */
const Confusion: React.FC<{ cm: TestReport['confusion_matrix'] }> = ({ cm }) => {
  const rows = cm.rows_true_cols_pred;
  const small = rows.length <= 6;
  const cell = (v: number, total: number, diag: boolean) => {
    const f = total ? v / total : 0;
    return { background: f === 0 ? undefined : diag ? `rgb(var(--brand-600) / ${0.15 + 0.85 * f})` : `rgb(var(--red-500) / ${0.15 + 0.85 * f})`, color: f > 0.5 ? 'rgb(var(--surface))' : undefined };
  };
  if (small) {
    return (
      <div className="overflow-x-auto">
        <table className="text-sm border-separate border-spacing-1">
          <thead>
            <tr><th className="text-left text-xs font-medium text-slate-500 pr-2">True ↓ / Predicted →</th>
              {cm.labels.map(l => <th key={l} className="text-xs font-medium text-slate-500 px-1 max-w-[6rem] align-bottom">{pretty(l)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const total = r.reduce((a, b) => a + b, 0);
              return (
                <tr key={i}>
                  <th className="text-left text-xs font-medium text-slate-600 pr-2 whitespace-nowrap">{pretty(cm.labels[i])}</th>
                  {r.map((v, j) => (
                    <td key={j} className="w-16 h-12 text-center rounded-lg bg-slate-50 tabular-nums font-semibold text-slate-700" style={cell(v, total, i === j)} title={`${v} of ${total}`}>{v}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <div className="grid gap-px w-full max-w-md" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }} role="img" aria-label="Confusion matrix heatmap">
      {rows.flatMap((r, i) => {
        const total = r.reduce((a, b) => a + b, 0);
        return r.map((v, j) => <div key={`${i}-${j}`} className="aspect-square rounded-[2px] bg-slate-100" style={cell(v, total, i === j)} title={`${pretty(cm.labels[i])} → ${pretty(cm.labels[j])}: ${v}`} />);
      })}
    </div>
  );
};

const topConfusions = (cm: TestReport['confusion_matrix'], n = 5) =>
  cm.rows_true_cols_pred.flatMap((r, i) => r.map((v, j) => ({ from: cm.labels[i], to: cm.labels[j], v, of: r.reduce((a, b) => a + b, 0) })))
    .filter(x => x.from !== x.to && x.v > 0).sort((a, b) => b.v - a.v).slice(0, n);

export const DataAndModel: React.FC<DataAndModelProps> = ({ onBack }) => {
  const items = useLiveQuery(getFeedback) ?? [];
  const [confirmClear, setConfirmClear] = useState(false);
  const toast = useToast();
  const [models, setModels] = useState<Record<string, ModelInfo | null>>({});
  const breedModel = useBreedModel();

  // Show the metadata of the model the app actually uses: the chosen breed model, and symptoms v2 when deployed.
  const files: Record<(typeof TASKS)[number]['model'], string[]> = { breeds: [breedModel.task], skin: ['skin'], symptoms: ['symptoms_v2', 'symptoms'] };

  useEffect(() => {
    for (const f of Object.values(files).flat()) {
      if (f in models) continue;
      setModels(prev => ({ ...prev, [f]: null }));
      fetch(`${import.meta.env.BASE_URL}models/${f}.json`)
        .then(r => r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : undefined) // dev server answers unknown paths with index.html
        .then((m?: ModelInfo) => { if (m) setModels(prev => ({ ...prev, [f]: m })); })
        .catch(() => {});
    }
  }, [breedModel.task]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClear = async () => {
    setConfirmClear(false);
    const backup = items;
    await clearFeedback();
    toast({ title: `Deleted ${backup.length} labels`, action: { label: 'Undo', onClick: () => { restore([{ table: 'feedback', rows: backup }]); } } });
  };

  const [tab, setTab] = useState<(typeof TASKS)[number]['model']>('breeds');
  const sel = TASKS.find(t => t.model === tab)!;
  const m = files[tab].map(f => models[f]).find(Boolean) ?? undefined;
  const t = m?.test;
  const base = METRICS[tab];
  const weakest = t ? (Object.entries(t.recall) as [string, number][]).sort((a, b) => a[1] - b[1]).slice(0, t.confusion_matrix.labels.length <= 6 ? 6 : 5) : [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-6">
      <PageHeader icon={<ChartIcon />} title="Data and models" onBack={onBack}
        subtitle="How well each on-device model scored on test data it never saw, and the labels you've collected." />

      <div className="inline-flex rounded-2xl bg-slate-100 p-1" role="tablist" aria-label="Model">
        {TASKS.map(x => (
          <button key={x.model} role="tab" aria-selected={tab === x.model} onClick={() => setTab(x.model)}
            className={`h-11 px-5 rounded-xl text-sm font-semibold transition ${tab === x.model ? 'bg-surface shadow-lift text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}>{x.title}</button>
        ))}
      </div>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center gap-6">
          {(t?.accuracy ?? m?.test_accuracy) != null
            ? <ConfidenceRing value={(t?.accuracy ?? m?.test_accuracy)!} size={112} label="Test accuracy" />
            : <div className="w-28 h-28 rounded-full border-8 border-slate-100 grid place-items-center text-xs text-slate-500 text-center p-2">Not evaluated yet</div>}
          <div className="flex-1 min-w-0">
            <p className="text-sm text-slate-500">{sel.what}</p>
            <p className="font-semibold text-slate-900 mt-0.5">{m ? `${m.arch ?? m.type ?? 'model'}${m.quantized ? `, ${m.quantized === 'int4w' ? '4-bit weights' : 'int8 quantised'}` : ''}` : 'Loading…'}</p>
            {!t && m?.test_accuracy != null && <p className="mt-2 text-sm text-slate-500">Test accuracy only; a per-class breakdown isn't bundled with this model.</p>}
            {t && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <Stat label="Accuracy" value={pct(t.accuracy)} hint="top answer right" />
                <Stat label="Top-3" value={pct(t.top3_accuracy)} hint="right answer in top 3" />
                <Stat label="Macro F1" value={t.macro_f1.toFixed(3)} hint="balanced across classes" />
                <Stat label="Test examples" value={t.n_test.toLocaleString()} />
              </div>
            )}
            {base && (
              <p className="mt-4 text-sm text-slate-600">
                Baselines on the same test photos or texts: always guessing the most common class scores <span className="font-mono">{pct(base.majority_baseline.accuracy)}</span>
                {base.stronger_baselines.map(b => <span key={b.model}>; {b.model} <span className="font-mono">{pct(b.accuracy)}</span></span>)}.
              </p>
            )}
          </div>
        </div>
        {tab === 'breeds' && breedModel.available && <div className="mt-5 max-w-md"><BreedModelToggle model={breedModel} /></div>}
      </Card>

      {m?.benchmark?.length ? (
        <Card className="p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-slate-900">Benchmark</h2>
          <p className="text-sm text-slate-500 mb-3">Configurations compared during training, as recorded with this model.</p>
          <Benchmark rows={m.benchmark} />
        </Card>
      ) : null}

      {t && (
        <div className="grid lg:grid-cols-2 gap-5">
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">Confusion matrix</h2>
            <p className="text-sm text-slate-500 mb-4">Rows are the true class, columns the prediction. Orange on the diagonal is correct; red off it is a mix-up.</p>
            <Confusion cm={t.confusion_matrix} />
          </Card>
          <Card className="p-5 sm:p-6 space-y-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">{weakest.length < t.confusion_matrix.labels.length ? 'Hardest classes' : 'Recall by class'}</h2>
              <p className="text-sm text-slate-500 mb-3">Share of each class the model got right.</p>
              <ul className="space-y-2.5">
                {weakest.map(([c, r]) => (
                  <li key={c}>
                    <div className="flex justify-between text-sm mb-1"><span className="text-slate-700">{pretty(c)}</span><span className="tabular-nums text-slate-500">{pct(r)}</span></div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-brand-500 origin-left animate-grow" style={{ width: `${r * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 mb-2">Most common mix-ups</h2>
              <ul className="space-y-1.5 text-sm">
                {topConfusions(t.confusion_matrix).map(x => (
                  <li key={x.from + x.to} className="flex justify-between gap-3">
                    <span className="text-slate-700">{pretty(x.from)} <span className="text-slate-500">read as</span> {pretty(x.to)}</span>
                    <span className="tabular-nums text-slate-500 shrink-0">{x.v} of {x.of}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </div>
      )}

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">Your labels</h2>
            <p className="text-sm text-slate-500 max-w-xl mt-1">
              When you confirm or correct a prediction, the example is saved only on this device. Export it and run
              <code className="mx-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-xs">python ml/preprocess.py --feedback petguide-feedback.json</code>
              then the training scripts to retrain with your corrections.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button onClick={exportFeedbackJson} disabled={!items.length} className="h-11 px-4 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:opacity-40 inline-flex items-center gap-2"><DownloadIcon className="w-5 h-5" /> JSON</button>
            <button onClick={exportFeedbackCsv} disabled={!items.length} className="h-11 px-4 rounded-xl bg-slate-100 text-slate-800 font-semibold hover:bg-slate-200 disabled:opacity-40 inline-flex items-center gap-2"><DownloadIcon className="w-5 h-5" /> CSV</button>
            <button onClick={() => setConfirmClear(true)} disabled={!items.length} className="h-11 px-4 rounded-xl bg-red-50 text-red-700 font-semibold hover:bg-red-100 disabled:opacity-40">Clear</button>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-3">
          {TASKS.map(({ task, title }) => {
            const mine = items.filter(i => i.task === task);
            const correct = mine.filter(i => i.correct).length;
            return (
              <div key={task} className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-sm text-slate-500">{title}</p>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{mine.length}</p>
                <p className="text-xs text-slate-500">{mine.length ? `model right on ${correct}` : 'none yet'}</p>
              </div>
            );
          })}
        </div>
        {items.length > 0 && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500"><tr><th className="py-2 font-medium">When</th><th className="font-medium">Model said</th><th className="font-medium">Your label</th><th className="font-medium">Input</th></tr></thead>
              <tbody>
                {items.slice(-8).reverse().map(i => (
                  <tr key={i.id} className="border-t border-slate-200">
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-500">{new Date(i.createdAt).toLocaleString()}</td>
                    <td className="pr-3 text-slate-700">{pretty(i.predicted)} <span className="text-slate-400">{Math.round(i.confidence * 100)}%</span></td>
                    <td className={`pr-3 font-medium ${i.correct ? 'text-green-700' : 'text-amber-700'}`}>{pretty(i.label)}</td>
                    <td className="py-1">{i.image ? <img src={i.image} alt="" className="h-10 w-10 object-cover rounded-lg" /> : <span className="line-clamp-1 text-slate-600">{i.text}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <ConfirmDialog open={confirmClear} title="Delete all saved labels?" confirmLabel="Delete labels" onConfirm={handleClear} onCancel={() => setConfirmClear(false)}
        body={<>This removes the {items.length} labels stored on this device. Export them first if you want to retrain with them. You can undo for a few seconds afterwards.</>} />
    </div>
  );
};
