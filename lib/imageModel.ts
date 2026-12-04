// In-browser image classification with onnxruntime-web (WASM). Vite bundles the WASM binary from node_modules, so it is served by this app - no CDN.
// Preprocessing mirrors ml/train_image.py:eval_transform and is driven entirely by the model's JSON: centre crop of
// `crop` x the limiting side, resize to `input` (NCHW, any size such as 224 or 384), RGB, /255, `mean`/`std`, CHW float32.
// `breeds_hq` is an optional, much larger breed model; the app only offers it when models/breeds_hq.json is deployed.
import * as ort from 'onnxruntime-web/wasm';
import type { Prediction } from '../types';

export type ImageTask = 'breeds' | 'breeds_hq' | 'skin';

interface ModelMeta {
  arch: string;
  classes: string[];
  input: [number, number, number, number];
  crop: number;
  mean: number[];
  std: number[];
  unsure_below: number;
  test_accuracy?: number;
}

const BASE = import.meta.env.BASE_URL;

const cache = new Map<ImageTask, Promise<{ session: ort.InferenceSession; meta: ModelMeta }>>();
const listeners = new Map<ImageTask, Set<(fraction: number) => void>>();

/** Whether a model is deployed, and its download size in bytes (from the .onnx Content-Length) when known. */
const avail = new Map<ImageTask, Promise<{ available: boolean; bytes?: number }>>();
export function modelInfo(task: ImageTask) {
  if (!avail.has(task)) avail.set(task, (async () => {
    // Vite's dev server answers unknown paths with index.html, so require a JSON content type.
    const json = await fetch(`${BASE}models/${task}.json`, { method: 'HEAD' }).catch(() => null);
    if (!json?.ok || !json.headers.get('content-type')?.includes('json')) return { available: false };
    const onnx = await fetch(`${BASE}models/${task}.onnx`, { method: 'HEAD' }).catch(() => null);
    const len = Number(onnx?.headers.get('content-length'));
    return { available: !!onnx?.ok, bytes: len > 0 ? len : undefined };
  })());
  return avail.get(task)!;
}

/** Downloads the .onnx with progress (0..1) so the large model can show how far along it is. */
async function fetchBytes(url: string, onProgress: (f: number) => void): Promise<Uint8Array> {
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
    if (total) onProgress(Math.min(1, got / total));
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  onProgress(1);
  return out;
}

/** Loads (once) and caches a model. `onProgress` gets download progress, also when joining a load already running. */
export function loadModel(task: ImageTask, onProgress?: (fraction: number) => void) {
  if (onProgress) {
    if (!listeners.has(task)) listeners.set(task, new Set());
    listeners.get(task)!.add(onProgress);
  }
  if (!cache.has(task)) {
    const report = (f: number) => listeners.get(task)?.forEach(l => l(f));
    const p = (async () => {
      const meta: ModelMeta = await (await fetch(`${BASE}models/${task}.json`)).json();
      const bytes = await fetchBytes(`${BASE}models/${task}.onnx`, report);
      const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
      return { session, meta };
    })();
    p.catch(() => cache.delete(task)); // allow a retry after a failed load
    p.then(() => listeners.delete(task), () => listeners.delete(task));
    cache.set(task, p);
  }
  return cache.get(task)!;
}

function toTensor(img: ImageBitmap, meta: ModelMeta): ort.Tensor {
  const [, , h, w] = meta.input; // NCHW; any size the exported model declares (224, 384, ...)
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // centre crop with the model's aspect ratio, sized by `crop` of the limiting side
  const k = Math.min(img.width / w, img.height / h) * meta.crop;
  const sw = w * k, sh = h * k;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h); // RGBA
  const n = w * h;
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) out[c * n + i] = (data[i * 4 + c] / 255 - meta.mean[c]) / meta.std[c];
  }
  return new ort.Tensor('float32', out, [1, 3, h, w]);
}

export async function classifyImage(task: ImageTask, file: Blob, onProgress?: (fraction: number) => void) {
  const { session, meta } = await loadModel(task, onProgress);
  const bmp = await createImageBitmap(file);
  const t0 = performance.now();
  // use the graph's own tensor names so re-exported models work unchanged
  const out = await session.run({ [session.inputNames[0]]: toTensor(bmp, meta) });
  const ms = performance.now() - t0;
  bmp.close();
  const logits = Array.from(out[session.outputNames[0]].data as Float32Array);
  const m = Math.max(...logits);
  const e = logits.map(z => Math.exp(z - m));
  const sum = e.reduce((a, b) => a + b, 0);
  const predictions: Prediction[] = meta.classes
    .map((label, i) => ({ label, prob: e[i] / sum }))
    .sort((a, b) => b.prob - a.prob);
  return { predictions, unsure: predictions[0].prob < meta.unsure_below, ms, meta };
}

// Downscaled JPEG data URL for the local feedback store and scan history. Short side 256 keeps the store small;
// it is below some models' input size (e.g. 384), so retraining from feedback upsamples these images.
export async function toDataUrl(file: Blob, short = 256): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, short / Math.min(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}
