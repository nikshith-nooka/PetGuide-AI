// Local persistence: pet profile, activity history and labelled feedback for retraining.
// ponytail: localStorage (~5 MB). Feedback images are ~15-30 kB each, so a few hundred fit; move feedback
// to IndexedDB if users collect more than that.

export type FeedbackTask = 'breed' | 'skin' | 'symptom';

export interface FeedbackItem {
  id: string;
  task: FeedbackTask;
  label: string; // what the user says is correct
  predicted: string; // what the model said
  confidence: number;
  correct: boolean;
  image?: string; // downscaled JPEG data URL (breed/skin)
  text?: string; // symptom description
  ts: string;
}

export interface HistoryItem {
  ts: string;
  kind: string;
  summary: string;
}

const KEYS = { pet: 'petguide.pet', details: 'petguide.details', history: 'petguide.history', feedback: 'petguide.feedback', vets: 'petguide.vets' } as const;

export function load<T>(key: keyof typeof KEYS, fallback: T): T {
  try {
    const raw = localStorage.getItem(KEYS[key]);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: keyof typeof KEYS, value: unknown): boolean {
  try {
    if (value === null) localStorage.removeItem(KEYS[key]);
    else localStorage.setItem(KEYS[key], JSON.stringify(value));
    return true;
  } catch (e) {
    console.error('Could not save to local storage (quota full?)', e);
    return false;
  }
}

export function addHistory(kind: string, summary: string) {
  const items = load<HistoryItem[]>('history', []);
  save('history', [{ ts: new Date().toISOString(), kind, summary }, ...items].slice(0, 50));
}

export const getFeedback = () => load<FeedbackItem[]>('feedback', []);

export function addFeedback(item: Omit<FeedbackItem, 'id' | 'ts' | 'correct'>): boolean {
  const full: FeedbackItem = { ...item, id: crypto.randomUUID(), ts: new Date().toISOString(), correct: item.label === item.predicted };
  return save('feedback', [...getFeedback(), full]);
}

export const clearFeedback = () => save('feedback', []);

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

// JSON is what `python ml/preprocess.py --feedback <file>` consumes.
export function exportFeedbackJson() {
  download('petguide-feedback.json', JSON.stringify({ version: 1, exported: new Date().toISOString(), items: getFeedback() }), 'application/json');
}

// CSV for a quick look in a spreadsheet; images are left out (use the JSON export for retraining).
export function exportFeedbackCsv() {
  const cols = ['id', 'ts', 'task', 'predicted', 'label', 'correct', 'confidence', 'text', 'has_image'] as const;
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = getFeedback().map(f =>
    [f.id, f.ts, f.task, f.predicted, f.label, f.correct, f.confidence.toFixed(4), f.text ?? '', f.image ? 'yes' : 'no'].map(esc).join(','));
  download('petguide-feedback.csv', [cols.join(','), ...rows].join('\n'), 'text/csv');
}
