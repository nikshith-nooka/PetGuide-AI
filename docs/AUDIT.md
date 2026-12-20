# Audit, December 2026

Claims checked against the code and the live site (https://petguide.nikshith.cv), and what was changed.

## Models and AI (what produces each result)

| Feature | Source | Evidence |
|---|---|---|
| Breed from a photo | Trained model: DINOv2 ViT-S/14 features + linear head, Oxford-IIIT Pet (CC BY-SA 4.0), int8 ONNX in the browser | 94.6% top-1 on 3,669 test photos vs 2.7% always-majority and 92.3% / 91.6% fine-tuned EfficientNet-B0 / MobileNetV3 (`ml/metrics.json`, added in this audit) |
| Skin photo check | Trained model, sanjayS059/Pet_disease (card says MIT, mixed provenance) | 72.9% on 48 test photos vs 18.8% always-majority (`ml/metrics.json`); labelled "rough guide" |
| Symptom problem area | Trained model (TF-IDF + linear SVM) on karenwky/pet-health-symptoms-dataset, **text written by a language model** | 83.3% on 300 synthetic test texts vs 20% always-majority and 79.7% for the v1 TF-IDF + logistic regression (`ml/metrics.json`). Labelled "trained on synthetic text only" on the symptom checker and Data and models (added in this audit) |
| Symptom urgency | Written rules (warning signs, negation) | `npm run eval`: 100% red-flag recall on 92 emergencies, 89.3% urgency on 159 (re-run 2026-12-20, matches the README) |
| Vet assistant | Retrieval over built-in care notes | `npm run eval`: 95.5% top-1 / 100% top-3 on 88 questions (re-run, matches) |

Data and models (`/data-and-model`) now shows each model's baselines next to its accuracy; `npm test` checks
`ml/metrics.json` against the reports and that every model beats the majority baseline.

## Routes

Every screen has a path in `lib/routes.ts`. Before: unknown paths, `/admin` and `/login` answered 200 with the app.
Now `cloudflare/prepare.mjs` writes the route list for the Worker, which answers anything else with a 404 and the
app's "not found" page. `public/sitemap.xml` and a `Sitemap:` line in robots.txt; `npm test` checks every sitemap
path is a route.

## Accounts

Before: local accounts (PBKDF2 hashes in IndexedDB) that kept people apart inside one browser without encrypting
anything. Now guest-only (owner's decision, 2026-12-20): no sign-in, no passwords, one database per browser with
several pets, and a *Your data* page (counts, backup, restore, delete everything). Old account data is moved into the
one database on the next visit, then the account databases and hashes are deleted (`foldOldAccounts`, unit-tested and
checked on the live site with a seeded old account). No D1: nothing here needs cross-device sync.

## Design

Ledger with an orange accent (#B4520E / #F08942), IBM Plex. `npm test` checks every text/fill pair the screens use for
WCAG AA in both modes (lowest 4.56:1). Accent vs error red: CIEDE2000 14.0 / 15.6, so every error shows an icon with
the words. The intro screen is unchanged (its file hashes are checked).

## Security

No backend and no secrets. `npm audit --omit=dev`: 0 vulnerabilities. Content Security Policy and the backup import
were already tested; unchanged.

## Deploy and CI

`npm run deploy` stamps the commit (`npx wrangler@4 deployments list --name nikshith-petguide`). CI on main: type
check, unit checks, evals, sub-path build with size budget, smoke test in headless Chrome, Playwright on desktop and
Pixel 7 with no retries. Dependabot targets main; the two old PRs against `dev` were closed.
