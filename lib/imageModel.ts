// In-browser image classification with onnxruntime-web (WASM). Vite bundles the WASM binary from node_modules, so it is served by this app - no CDN.
// Preprocessing mirrors ml/train_image.py:eval_transform and is driven entirely by the model's JSON: centre crop of
// `crop` x the limiting side, resize to `input` (NCHW, any size such as 224 or 384), RGB, /255, `mean`/`std`, CHW float32.
// `breeds_hq` is an optional, much larger breed model; the app only offers it when models/breeds_hq.json is deployed.
// Models and the engine are saved in the 'petguide-models' cache the first time they are used (or from Settings), so
// image checks work offline afterwards; Settings shows what is saved and can remove it.
import * as ort from 'onnxruntime-web/wasm';
import type { Prediction } from '../types';
import { getModelFiles, type ImageTask } from './modelCache';
import { decodePhoto } from './photo';

export type { ImageTask } from './modelCache';
export { modelInfo } from './modelCache';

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
      const { engine, model } = await getModelFiles(task, report);
      ort.env.wasm.wasmBinary = engine; // from the models cache, so no second download and it works offline
      const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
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
  const bmp = await decodePhoto(file); // type, size and dimension checks first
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

// Kept here too so existing imports work; lib/photo.ts has no onnxruntime dependency.
export { toDataUrl } from './photo';
