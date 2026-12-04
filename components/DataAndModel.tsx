import React, { useEffect, useState } from 'react';
import { BackIcon, DownloadIcon } from './icons/ActionIcons';
import { clearFeedback, exportFeedbackCsv, exportFeedbackJson, getFeedback, load, type HistoryItem } from '../lib/store';

interface DataAndModelProps {
  onBack: () => void;
}

interface ModelInfo {
  name: string;
  arch?: string;
  type?: string;
  classes: string[];
  quantized?: boolean;
  val_acc?: number;
  test_accuracy?: number;
}

const TASKS = [
  { task: 'breed', model: 'breeds', title: 'Breed classifier' },
  { task: 'skin', model: 'skin', title: 'Skin condition classifier' },
  { task: 'symptom', model: 'symptoms', title: 'Symptom text classifier' },
] as const;

export const DataAndModel: React.FC<DataAndModelProps> = ({ onBack }) => {
  const [items, setItems] = useState(getFeedback);
  const [models, setModels] = useState<Record<string, ModelInfo>>({});
  const history = load<HistoryItem[]>('history', []);

  useEffect(() => {
    for (const { model } of TASKS) {
      fetch(`${import.meta.env.BASE_URL}models/${model}.json`)
        .then(r => r.json())
        .then((m: ModelInfo) => setModels(prev => ({ ...prev, [model]: { ...m, name: model } })))
        .catch(() => {});
    }
  }, []);

  const handleClear = () => {
    if (window.confirm('Delete all locally stored feedback? Export it first if you want to keep it.')) {
      clearFeedback();
      setItems([]);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 flex flex-col min-h-screen">
      <header className="flex items-center justify-between gap-3 mb-8">
        <h1 className="text-2xl font-bold text-slate-800">Data & Model</h1>
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition-colors">
          <BackIcon className="w-4 h-4" />
          Dashboard
        </button>
      </header>

      <p className="text-sm text-slate-600 mb-6">
        Every model runs in your browser. When you confirm or correct a prediction, the example is saved <strong>only on this device</strong>.
        Export it and run <code className="bg-slate-100 px-1 rounded">python ml/preprocess.py --feedback petguide-feedback.json</code> followed by the training scripts to retrain with your corrections.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {TASKS.map(({ task, model, title }) => {
          const mine = items.filter(i => i.task === task);
          const correct = mine.filter(i => i.correct).length;
          const m = models[model];
          return (
            <div key={task} className="bg-surface rounded-2xl shadow p-5 border">
              <h2 className="font-bold text-slate-800">{title}</h2>
              <p className="text-xs text-slate-500 mb-3">
                {m ? `${m.arch ?? m.type}${m.quantized ? ' (int8)' : ''} · ${m.classes.length} classes` : 'loading…'}
                {m?.test_accuracy !== undefined && ` · test accuracy ${(m.test_accuracy * 100).toFixed(1)}%`}
              </p>
              <p className="text-3xl font-bold text-indigo-600">{mine.length}</p>
              <p className="text-sm text-slate-500">labelled examples collected</p>
              {mine.length > 0 && <p className="text-sm text-slate-500 mt-1">Model was right on {correct} of {mine.length} ({Math.round((correct / mine.length) * 100)}%)</p>}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3 mb-8">
        <button onClick={exportFeedbackJson} disabled={!items.length} className="bg-indigo-600 text-white font-semibold py-2 px-4 rounded-lg hover:bg-indigo-700 disabled:bg-indigo-300 inline-flex items-center gap-2">
          <DownloadIcon className="w-5 h-5" /> Export JSON (for retraining)
        </button>
        <button onClick={exportFeedbackCsv} disabled={!items.length} className="bg-slate-100 text-slate-700 font-semibold py-2 px-4 rounded-lg hover:bg-slate-200 disabled:text-slate-400 inline-flex items-center gap-2">
          <DownloadIcon className="w-5 h-5" /> Export CSV
        </button>
        <button onClick={handleClear} disabled={!items.length} className="bg-red-50 text-red-700 font-semibold py-2 px-4 rounded-lg hover:bg-red-100 disabled:text-red-300">
          Clear collected data
        </button>
      </div>

      {items.length > 0 && (
        <div className="bg-surface rounded-2xl shadow p-5 border mb-6 overflow-x-auto">
          <h2 className="font-bold text-slate-800 mb-3">Latest feedback</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-1">When</th><th>Task</th><th>Model said</th><th>Correct label</th><th>Input</th></tr></thead>
            <tbody>
              {items.slice(-10).reverse().map(i => (
                <tr key={i.id} className="border-t border-slate-100">
                  <td className="py-2 pr-2 whitespace-nowrap">{new Date(i.ts).toLocaleString()}</td>
                  <td className="pr-2">{i.task}</td>
                  <td className="pr-2">{i.predicted} ({Math.round(i.confidence * 100)}%)</td>
                  <td className={`pr-2 ${i.correct ? 'text-green-700' : 'text-amber-700'}`}>{i.label}</td>
                  <td>{i.image ? <img src={i.image} alt="" className="h-10 w-10 object-cover rounded" /> : <span className="line-clamp-2">{i.text}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {history.length > 0 && (
        <div className="bg-surface rounded-2xl shadow p-5 border">
          <h2 className="font-bold text-slate-800 mb-3">Recent activity</h2>
          <ul className="text-sm text-slate-600 space-y-1">
            {history.slice(0, 15).map((h, i) => <li key={i}><span className="text-slate-400">{new Date(h.ts).toLocaleString()}</span> · {h.kind}: {h.summary}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
};
