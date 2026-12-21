// Scores the help assistant (Settings) on ml/eval/help_questions.json: is the right passage shown, and is nothing
// shown for questions the app's own text doesn't cover? `node scripts/eval_help.ts`. Exits 1 below 18/20 or on any
// off-topic answer, so a change to data/appHelp.ts or lib/retrieval.ts can't quietly break it.
import { readFileSync } from 'node:fs';
import { searchHelp } from '../lib/retrieval.ts';

const set = JSON.parse(readFileSync(new URL('../ml/eval/help_questions.json', import.meta.url), 'utf8')) as { questions: [string, string][]; holdout: [string, string][]; off_topic: string[] };
const misses = (qs: [string, string][]) => qs.filter(([q, want]) => searchHelp(q)?.topic !== want).map(([q, want]) => `${q} -> ${searchHelp(q)?.topic ?? '(nothing)'} (want ${want})`);
const main = misses(set.questions), hold = misses(set.holdout);
const wrongly = set.off_topic.filter(q => searchHelp(q)).map(q => `${q} -> ${searchHelp(q)!.topic}`);
console.log(`help main: ${set.questions.length - main.length}/${set.questions.length} right passage`);
console.log(`help holdout: ${set.holdout.length - hold.length}/${set.holdout.length} right passage`);
console.log(`help off-topic answered: ${wrongly.length}/${set.off_topic.length}`);
for (const m of [...main, ...hold, ...wrongly]) console.log(`  ${m}`);
if (set.questions.length - main.length < 18 || wrongly.length) process.exit(1);
