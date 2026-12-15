// Size budget for the built site (dist/). Three limits:
// - first visit: everything the service worker precaches (dist/sw.js lists it), downloaded before the app works offline;
// - any one file: the photo models are the largest. GitHub refuses files over 100 MB, so a model near that is a problem
//   long before Pages is;
// - the whole site: GitHub Pages publishes up to 1 GB.
// Usage: npm run build && npm run check:size   (in CI the table also goes to the job summary)
import { appendFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const MiB = 1024 * 1024;
const MAX_FIRST_VISIT = 12 * MiB;
const MAX_FILE = 60 * MiB;
const MAX_TOTAL = 200 * MiB;

const dist = resolve(import.meta.dirname, '..', 'dist');
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
const files = walk(dist).map(f => ({ path: relative(dist, f), size: statSync(f).size })).sort((a, b) => b.size - a.size);
const total = files.reduce((s, f) => s + f.size, 0);

// The precache list holds URLs under the base path (e.g. /PetGuide-AI/assets/x.js); '<base>' itself is index.html.
const sw = readFileSync(join(dist, 'sw.js'), 'utf8');
const precache: string[] = JSON.parse(/self\.__PRECACHE = (\[.*?\]);/.exec(sw)![1]);
const swBase = /self\.__BASE = '([^']*)'/.exec(sw)![1];
const firstVisit = precache.reduce((s, u) => s + statSync(join(dist, u === swBase ? 'index.html' : u.slice(swBase.length))).size, 0)
  + statSync(join(dist, 'sw.js')).size;

const mb = (n: number) => `${(n / MiB).toFixed(1)} MiB`;
const lines = [
  '| | Size | Limit |', '|---|---|---|',
  `| First visit (${precache.length} precached files + sw.js) | ${mb(firstVisit)} | ${mb(MAX_FIRST_VISIT)} |`,
  `| dist total (${files.length} files) | ${mb(total)} | ${mb(MAX_TOTAL)} |`,
  ...files.slice(0, 5).map(f => `| ${f.path} | ${mb(f.size)} | ${mb(MAX_FILE)} |`),
];
console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Size budget\n\n${lines.join('\n')}\n`);

const errors = [
  ...(firstVisit > MAX_FIRST_VISIT ? [`The first visit downloads ${mb(firstVisit)}, over ${mb(MAX_FIRST_VISIT)}.`] : []),
  ...files.filter(f => f.size > MAX_FILE).map(f => `${f.path} is ${mb(f.size)}, over the ${mb(MAX_FILE)} file limit.`),
  ...(total > MAX_TOTAL ? [`dist is ${mb(total)}, over the ${mb(MAX_TOTAL)} total limit.`] : []),
];
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('Size budget: OK');
