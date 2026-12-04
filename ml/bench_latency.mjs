// Browser-relevant latency: runs public/models/<name>.onnx with the SAME onnxruntime-web WASM build the app
// bundles (node_modules/onnxruntime-web), single-threaded (the default when the page is not cross-origin
// isolated, which is the case for this app). Reports session-create time and median/p90 of 20 runs after
// 3 warm-ups. Desktop Node numbers are a lower bound for phones.
//
//   node ml/bench_latency.mjs breeds breeds_hq skin
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as ort from 'onnxruntime-web/wasm';

const root = fileURLToPath(new URL('..', import.meta.url));
ort.env.wasm.numThreads = Number(process.env.THREADS || 1);
const out = {};
for (const name of process.argv.slice(2)) {
  const meta = JSON.parse(readFileSync(`${root}public/models/${name}.json`, 'utf8'));
  const file = `${root}public/models/${name}.onnx`;
  const t0 = performance.now();
  const session = await ort.InferenceSession.create(readFileSync(file), { executionProviders: ['wasm'] });
  const load = performance.now() - t0;
  const [, c, h, w] = meta.input;
  const x = new ort.Tensor('float32', Float32Array.from({ length: c * h * w }, () => Math.random() - 0.5), [1, c, h, w]);
  const times = [];
  for (let i = 0; i < 23; i++) {
    const s = performance.now();
    await session.run({ input: x });
    if (i >= 3) times.push(performance.now() - s);
  }
  times.sort((a, b) => a - b);
  out[name] = {
    arch: meta.arch, input: meta.input, mb: +(statSync(file).size / 1e6).toFixed(1), threads: ort.env.wasm.numThreads,
    session_create_ms: Math.round(load), median_ms: Math.round(times[10]), p90_ms: Math.round(times[17]),
  };
  console.log(name, out[name]);
}
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
