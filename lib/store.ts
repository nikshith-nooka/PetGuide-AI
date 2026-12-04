// App-facing helpers over the local database (lib/db.ts): activity, labelled feedback and file downloads.
import { create, db, logActivity } from './db.ts';
import type { FeedbackRec } from './schema.ts';

export type FeedbackTask = FeedbackRec['task'];
export type FeedbackItem = FeedbackRec;

export const addHistory = (kind: string, summary: string, petId?: string) => logActivity(kind, summary, petId).catch(e => console.error(e));

export async function addFeedback(item: Omit<FeedbackRec, 'id' | 'createdAt' | 'updatedAt' | 'correct'>): Promise<boolean> {
  try {
    await create('feedback', { ...item, correct: item.label === item.predicted });
    return true;
  } catch (e) {
    console.error('Could not save feedback', e);
    return false;
  }
}

export const getFeedback = () => db.t('feedback').orderBy('createdAt').toArray();

export async function clearFeedback() {
  await db.transaction('rw', db.t('feedback'), db.audit, async () => {
    const n = await db.t('feedback').count();
    await db.t('feedback').clear();
    await db.audit.add({ at: new Date().toISOString(), table: 'feedback', recordId: '*', op: 'delete', summary: `cleared ${n}` });
  });
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// JSON is what `python ml/preprocess.py --feedback <file>` consumes (items keep the old `ts` field).
export async function exportFeedbackJson() {
  const items = (await getFeedback()).map(({ createdAt, updatedAt: _u, ...f }) => ({ ...f, ts: createdAt }));
  download('petguide-feedback.json', JSON.stringify({ version: 1, exported: new Date().toISOString(), items }), 'application/json');
}

// CSV for a quick look in a spreadsheet; images are left out (use the JSON export for retraining).
export async function exportFeedbackCsv() {
  const cols = ['id', 'ts', 'task', 'predicted', 'label', 'correct', 'confidence', 'text', 'has_image'] as const;
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = (await getFeedback()).map(f =>
    [f.id, f.createdAt, f.task, f.predicted, f.label, f.correct, f.confidence.toFixed(4), f.text ?? '', f.image ? 'yes' : 'no'].map(esc).join(','));
  download('petguide-feedback.csv', [cols.join(','), ...rows].join('\n'), 'text/csv');
}
