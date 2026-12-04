// Runs the offline producers on a batch of inputs for ml/compare_gemini.py. Reads JSON on stdin, writes JSON on stdout.
// Image models run in Python (onnxruntime, same preprocessing); their class probabilities come in here and are
// turned into the same output objects the app shows.
//   in:  { symptoms: [{id, text}], breeds: [{id, predictions}], skin: [{id, predictions}], skinUnsureBelow }
//   out: { symptoms: [{id, result, ms}], breeds: [{id, result}], skin: [{id, result}] }
import { readFileSync } from 'node:fs';
import { analyzePetImage, analyzeWound, triageSymptoms } from '../lib/offline.ts';
import type { SymptomModel } from '../lib/symptomModel.ts';
import type { Prediction } from '../types.ts';

const input = JSON.parse(readFileSync(0, 'utf8')) as {
  symptoms: { id: string; text: string }[];
  breeds: { id: string; predictions: Prediction[] }[];
  skin: { id: string; predictions: Prediction[] }[];
  skinUnsureBelow: number;
};
const model: SymptomModel = JSON.parse(readFileSync(new URL('../public/models/symptoms.json', import.meta.url), 'utf8'));

const out = {
  symptoms: input.symptoms.map(({ id, text }) => {
    const t0 = performance.now();
    const result = triageSymptoms(model, text);
    return { id, result, ms: performance.now() - t0 };
  }),
  breeds: input.breeds.map(({ id, predictions }) => ({ id, result: analyzePetImage(predictions) })),
  skin: input.skin.map(({ id, predictions }) => ({ id, result: analyzeWound(predictions, input.skinUnsureBelow) })),
};
process.stdout.write(JSON.stringify(out));
