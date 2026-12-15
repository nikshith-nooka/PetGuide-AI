// Scores the symptom checker on ml/eval/triage_cases.json (and the negation set, triage_negation.json), the way the app runs it (symptoms_v2.json when present,
// red-flag rules, the profile's life stage). `node scripts/eval_triage.ts [out.json]`
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { findRedFlags, triage, type SymptomModel } from '../lib/symptomModel.ts';

const root = new URL('..', import.meta.url);
const v2 = new URL('public/models/symptoms_v2.json', root);
const model: SymptomModel = JSON.parse(readFileSync(existsSync(v2) ? v2 : new URL('public/models/symptoms.json', root), 'utf8'));
const { cases } = JSON.parse(readFileSync(new URL('ml/eval/triage_cases.json', root), 'utf8')) as { cases: [string, string, string, 'E' | 'V' | 'H', string][] };
const negation: typeof cases = JSON.parse(readFileSync(new URL('ml/eval/triage_negation.json', root), 'utf8')).cases;
const CODE = { Emergency: 'E', 'Vet Visit Soon': 'V', 'Home Care': 'H' } as const;
const RANK = { H: 0, V: 1, E: 2 };

function score(split?: string) {
  const rows = split === 'negation' ? negation : cases.filter(c => !split || c[0] === split);
  let right = 0, over = 0, under = 0, redHit = 0, redN = 0;
  const misses: string[] = [], overs: string[] = [];
  for (const [, , stage, want, text] of rows) {
    const got = CODE[triage(model, text, { lifeStage: stage as 'young' | 'adult' | 'senior' }).result.urgencyLevel];
    if (got === want) right++;
    if (RANK[got] > RANK[want]) { over++; overs.push(`${want}->${got}: ${text}`); }
    if (RANK[got] < RANK[want]) under++;
    if (want === 'E') { redN++; if (got === 'E' && findRedFlags(text).length) redHit++; else misses.push(`${got}: ${text}`); }
  }
  const r = (x: number) => +x.toFixed(3);
  return { n: rows.length, red_flag_recall: r(redHit / redN), red_flag_cases: redN, urgency_accuracy: r(right / rows.length), over_triage_rate: r(over / rows.length), under_triage_rate: r(under / rows.length), missed_red_flags: misses, over_triaged: overs };
}

const out = { model: existsSync(v2) ? 'symptoms_v2.json' : 'symptoms.json', all: score(), dev: score('dev'), test: score('test'), holdout: score('holdout'), negation: score('negation') };
const brief = (s: ReturnType<typeof score>) => `n=${s.n} red-flag recall ${s.red_flag_recall} (${s.red_flag_cases}) urgency acc ${s.urgency_accuracy} over ${s.over_triage_rate} under ${s.under_triage_rate}`;
console.log(`all:     ${brief(out.all)}\ndev:     ${brief(out.dev)}\ntest:    ${brief(out.test)}\nholdout: ${brief(out.holdout)}\nnegation: ${brief(out.negation)}`);
for (const k of ['all', 'negation'] as const) if (out[k].missed_red_flags.length) console.log(`missed (${k}):\n  ` + out[k].missed_red_flags.join('\n  '));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 1) + '\n');
// CI runs this: a missed emergency is a failure, whatever the other scores.
if (out.all.red_flag_recall < 1) { console.error('Red-flag recall is below 100%'); process.exit(1); }
