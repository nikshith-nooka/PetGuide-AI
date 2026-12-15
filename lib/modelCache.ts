// The image models and their engine, saved on this device. No onnxruntime import, so screens that only show or
// manage what is saved (Settings, the offline notice) stay out of the large image-model chunk.
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

export type ImageTask = 'breeds' | 'breeds_hq' | 'skin';
const BASE = import.meta.env.BASE_URL;

export const MODEL_CACHE = 'petguide-models';
export const ENGINE_URL = wasmUrl;
const onnxUrl = (task: ImageTask) => `${BASE}models/${task}.onnx`;
const openModels = () => (typeof caches === 'undefined' ? Promise.resolve(undefined) : caches.open(MODEL_CACHE).catch(() => undefined));

/** Size in bytes of a saved file, or undefined when it isn't saved on this device. */
export async function savedBytes(url: string): Promise<number | undefined> {
  const hit = await (await openModels())?.match(url);
  return hit ? Number(hit.headers.get('content-length')) || (await hit.blob()).size : undefined;
}
export const isSaved = async (task: ImageTask) => (await savedBytes(onnxUrl(task))) !== undefined && (await savedBytes(ENGINE_URL)) !== undefined;

/** Whether a model is deployed, and its download size in bytes (from the .onnx Content-Length) when known.
 *  Offline, a saved model counts as available. */
const avail = new Map<ImageTask, Promise<{ available: boolean; bytes?: number }>>();
export function modelInfo(task: ImageTask) {
  if (!avail.has(task)) avail.set(task, (async () => {
    // Vite's dev server answers unknown paths with index.html, so require a JSON content type.
    const json = await fetch(`${BASE}models/${task}.json`, { method: 'HEAD' }).catch(() => null);
    if (!json) { const bytes = await savedBytes(onnxUrl(task)); avail.delete(task); return { available: bytes !== undefined, bytes }; }
    if (!json.ok || !json.headers.get('content-type')?.includes('json')) return { available: false };
    const onnx = await fetch(onnxUrl(task), { method: 'HEAD' }).catch(() => null);
    const len = Number(onnx?.headers.get('content-length'));
    return { available: !!onnx?.ok, bytes: len > 0 ? len : undefined };
  })());
  return avail.get(task)!;
}

/** A file's bytes: from the models cache when saved, otherwise downloaded with progress and saved there. */
async function getBytes(url: string, onProgress: (got: number, total: number) => void): Promise<Uint8Array> {
  const store = await openModels();
  const hit = await store?.match(url);
  if (hit) { const b = new Uint8Array(await hit.arrayBuffer()); onProgress(b.length, b.length); return b; }
  const bytes = await fetchBytes(url, onProgress);
  // ponytail: saved under the file name, so a retrained model with the same name needs "Remove" in Settings first.
  await store?.put(url, new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.length) } }))
    .catch(e => console.warn('Model not saved for offline use (storage full?)', e));
  return bytes;
}

/** Engine + model bytes, with one progress fraction over both downloads. */
export async function getModelFiles(task: ImageTask, report: (f: number) => void) {
  const parts = { engine: [0, 0], model: [0, 0] };
  const tell = () => { const got = parts.engine[0] + parts.model[0], total = parts.engine[1] + parts.model[1]; if (total) report(Math.min(1, got / total)); };
  const [engine, model] = await Promise.all([
    getBytes(ENGINE_URL, (g, t) => { parts.engine = [g, t]; tell(); }),
    getBytes(onnxUrl(task), (g, t) => { parts.model = [g, t]; tell(); }),
  ]);
  report(1);
  return { engine, model };
}

/** Save a model (and the engine) for offline use without loading it. */
export const downloadModel = (task: ImageTask, onProgress: (f: number) => void) => getModelFiles(task, onProgress).then(() => undefined);

/** Remove a saved model; the engine goes too once no model needs it. */
export async function removeModel(task: ImageTask, all: ImageTask[]) {
  const store = await openModels();
  if (!store) return;
  await store.delete(onnxUrl(task));
  const left = await Promise.all(all.filter(t => t !== task).map(t => store.match(onnxUrl(t))));
  if (!left.some(Boolean)) await store.delete(ENGINE_URL);
  avail.delete(task);
}

/** Downloads a file with progress so the large model can show how far along it is. */
async function fetchBytes(url: string, onProgress: (got: number, total: number) => void): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Could not download ${url} (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) onProgress(got, total);
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  onProgress(got, got);
  return out;
}

