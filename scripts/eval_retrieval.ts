// Scores the vet assistant's search on ml/eval/assistant_questions.json: is an acceptable care note ranked
// first (top-1) or in the first three (top-3)? `node scripts/eval_retrieval.ts [out.json]`
import { readFileSync, writeFileSync } from 'node:fs';
import { search, MIN_SCORE } from '../lib/retrieval.ts';

const set = JSON.parse(readFileSync(new URL('../ml/eval/assistant_questions.json', import.meta.url), 'utf8')) as Record<'questions' | 'holdout', [string, string, string[]][]>;

function score(questions: [string, string, string[]][]) {
let top1 = 0, top3 = 0, shown = 0;
const misses: string[] = [];
for (const [species, q, ok] of questions) {
  // the app passes the pet's species; older versions of search() ignore the extra argument
  const raw = (search as (q: string, k?: number, o?: { species?: string }) => ReturnType<typeof search>)(q, 3, { species });
  const hits = raw.map(h => h.doc.topic);
  // what the assistant actually shows: the best note if it clears MIN_SCORE, plus a close second (VirtualVetChatbot)
  const show = raw[0]?.score >= MIN_SCORE ? [raw[0], ...(raw[1] && raw[1].score >= Math.max(MIN_SCORE, raw[0].score * 0.75) ? [raw[1]] : [])] : [];
  if (show.some(h => ok.includes(h.doc.topic))) shown++;
  if (ok.includes(hits[0])) top1++;
  if (hits.some(h => ok.includes(h))) top3++;
  else misses.push(`${q} -> ${hits.join(' | ') || '(nothing)'}`);
}
const r = (x: number) => +(x / questions.length).toFixed(3);
return { n: questions.length, top1: r(top1), top3: r(top3), answered_correctly: r(shown), top3_misses: misses };
}

const out = { main: score(set.questions), holdout: score(set.holdout) };
for (const [k, v] of Object.entries(out)) {
  console.log(`${k}: n=${v.n} top-1 ${v.top1} top-3 ${v.top3} answered correctly ${v.answered_correctly}`);
  if (v.top3_misses.length) console.log('  not in top 3:\n    ' + v.top3_misses.join('\n    '));
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 1) + '\n');
