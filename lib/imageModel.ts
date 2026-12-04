// In-browser image classification with onnxruntime-web (WASM). Vite bundles the WASM binary from node_modules, so it is served by this app - no CDN.
// Preprocessing mirrors ml/train_image.py:eval_transform exactly: centre square crop of `crop` x short side,
// resize to 224x224, RGB, /255, ImageNet mean/std, CHW float32.
import * as ort from 'onnxruntime-web/wasm';
import type { Prediction } from '../types';

export type ImageTask = 'breeds' | 'skin';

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

export function loadModel(task: ImageTask) {
  if (!cache.has(task)) {
    const p = (async () => {
      const meta: ModelMeta = await (await fetch(`${BASE}models/${task}.json`)).json();
      const session = await ort.InferenceSession.create(`${BASE}models/${task}.onnx`, { executionProviders: ['wasm'] });
      return { session, meta };
    })();
    p.catch(() => cache.delete(task)); // allow a retry after a failed load
    cache.set(task, p);
  }
  return cache.get(task)!;
}

function toTensor(img: ImageBitmap, meta: ModelMeta): ort.Tensor {
  const size = meta.input[2];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const s = Math.min(img.width, img.height) * meta.crop;
  ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size); // RGBA
  const n = size * size;
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) out[c * n + i] = (data[i * 4 + c] / 255 - meta.mean[c]) / meta.std[c];
  }
  return new ort.Tensor('float32', out, [1, 3, size, size]);
}

export async function classifyImage(task: ImageTask, file: Blob) {
  const { session, meta } = await loadModel(task);
  const bmp = await createImageBitmap(file);
  const t0 = performance.now();
  const out = await session.run({ input: toTensor(bmp, meta) });
  const ms = performance.now() - t0;
  bmp.close();
  const logits = Array.from(out.logits.data as Float32Array);
  const m = Math.max(...logits);
  const e = logits.map(z => Math.exp(z - m));
  const sum = e.reduce((a, b) => a + b, 0);
  const predictions: Prediction[] = meta.classes
    .map((label, i) => ({ label, prob: e[i] / sum }))
    .sort((a, b) => b.prob - a.prob);
  return { predictions, unsure: predictions[0].prob < meta.unsure_below, ms, meta };
}

// Downscaled JPEG data URL for the local feedback store (short side 256 >= the 224 crop used in training).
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
