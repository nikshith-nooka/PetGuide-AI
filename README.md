# PetGuide AI

PetGuide keeps a pet's profile, health records, reminders and care plan in one place in your browser, and helps you judge how urgent a symptom is.

[Live site](https://petguide.nikshith.cv) · [![CI](https://github.com/nikshith-nooka/PetGuide-AI/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/nikshith-nooka/PetGuide-AI/actions/workflows/ci.yml) · [MIT licence](LICENSE)

> **PetGuide gives general information, not a diagnosis. If you are worried about your pet, contact a vet.** If your pet
> has trouble breathing, collapses, has a seizure, may have eaten something toxic or is bleeding heavily, go to an
> emergency vet now. PetGuide can be wrong, and it says how sure it is.

![PetGuide home screen on a desktop, showing the sample pet Biscuit with today's care, what is coming up and the care plan](docs/screenshots/desktop-light-dashboard.webp)

The screenshot shows the labelled sample pet "Biscuit (sample)", whose details are made up. More screenshots are in [docs/features.md](docs/features.md#screenshots).

## What it does

- Keeps each pet's profile, medicines, vaccinations, vet visits, meals and weights in one place, with no account.
- Builds a care plan for the pet, and gives the reason and the care note behind every item.
- Shows what is overdue, due today and coming up, with snooze.
- Checks how urgent a symptom sounds. It looks for emergency warning signs first and tells you when to go to a vet.
- Finds a dog's or cat's breed, or checks a skin problem, from a photo. The model runs in the browser.
- Keeps working without internet after the first visit, except for map links. Your pets' details stay on your device.

The full feature list, every screen and the alert rules are in [docs/features.md](docs/features.md).

## How it works

Everything runs in the browser. There is no server API and no hosted AI model: the only network traffic is the site's own static files and the map links in the vet finder.

```mermaid
flowchart LR
  subgraph Browser["Your browser (everything runs here)"]
    UI["React screens"] --> DB[("IndexedDB: pets, records")]
    UI --> TRI["Symptom triage: warning-sign rules + text classifier"]
    UI --> RET["BM25 search: care notes, app help"]
    UI --> ORT["onnxruntime-web: breed and skin models"]
    ORT --> MC[("Cache Storage: saved models")]
    SW["Service worker"] --> SC[("Cache Storage: app shell")]
  end
  CF["Cloudflare Workers: static files only"] --> SW
  CF --> MC
  UI -. "map links, only when you tap one" .-> MAPS["Google Maps / OpenStreetMap"]
```

| Part | Where | What it uses |
|---|---|---|
| Screens | `App.tsx`, `components/` | React 19, Vite, Tailwind CSS. Routing is the History API (`lib/routes.ts`), with no router library |
| Local database | `lib/db.ts`, `lib/schema.ts` | IndexedDB through Dexie, with validation on every write |
| Symptom checker | `lib/symptomModel.ts` | A word list of emergency warning signs, then a text classifier scored in plain TypeScript |
| Photo checks | `lib/imageModel.ts` | ONNX models (DINOv2 backbone with a linear head trained here) run with onnxruntime-web |
| Vet assistant and help | `lib/retrieval.ts`, `data/` | BM25 search over built-in care notes and help text |
| Alerts | `lib/alerts.ts` | Pure functions over the records, run while the app is open |
| Offline | `public/sw.js` | A service worker that caches the app; photo models are saved on first use |
| Training | `ml/` | Python scripts that write the model files in `public/models/` |
| Hosting | `cloudflare/` | Static files on Cloudflare Workers |

More detail: [machine learning](docs/machine-learning.md), [development guide](docs/development.md) (offline behaviour, Content Security Policy, data integrity, design), [privacy and security](docs/privacy.md) and the [threat model](docs/security.md).

## Results

Every number here comes from a script in this repository, with the report it writes.

| What | Result | How it was measured |
|---|---|---|
| Symptom checker: emergencies caught | **100%** of 92 emergency descriptions (47.8% before the warning-sign rules) | `npm run eval`, [triage report](ml/reports/triage_eval.md) |
| Symptom checker: right urgency | **89.3%** of 159 descriptions; 4.4% rated less urgent than they should be | `npm run eval`, [triage report](ml/reports/triage_eval.md) |
| Symptom checker: "not vomiting" vs "not breathing" | **100%** of emergencies caught, 78.0% right urgency, on 41 negated descriptions | `npm run eval`, [triage report](ml/reports/triage_eval.md) |
| Vet assistant: a right care note shown | **95.5%** of 88 questions (top answer right 95.5%, in the top 3 100%) | `npm run eval`, [assistant report](ml/reports/assistant_eval.md) |
| Breed from a photo | 94.6% on 3,669 test photos (right breed in the top 3: 99.4%); always guessing the most common breed: 2.7%; fine-tuned EfficientNet-B0: 92.3% | `ml/evaluate.py`, [breed report](ml/reports/breeds.md) |
| Skin photo check | 72.9% on 48 test photos (most common class: 18.8%); small data, treat as a rough guide | `ml/evaluate.py`, [skin report](ml/reports/skin.md) |
| Speed in the browser | first breed result 241 ms after pressing the button, home usable in about 590 ms with 4x CPU and Fast 4G throttling | [browser report](ml/reports/browser_perf.md) |

The description sets were written by hand, not by real owners; the reports list this and the other caveats. **The 100%
figures are not a promise.** The warning-sign rules are a word list that was tuned while looking at most of these
descriptions. In an audit in December 2026, 20 new emergency descriptions were scored once and only 9 were caught. Those
11 misses were then added to the rules and to `npm test`, so there is no unseen score for the current rules. Expect
PetGuide to miss emergencies worded in new ways; every result that isn't an emergency now lists the signs that mean
"go now".

Per-model sizes, latency, the comparison with published Oxford-IIIT Pet results and the known weaknesses are in [docs/machine-learning.md](docs/machine-learning.md).

## Run it locally

You need Node.js 22.18 or newer. No API key or environment variables are needed, and the trained models are committed under `public/models/`.

```bash
git clone https://github.com/nikshith-nooka/PetGuide-AI.git
cd PetGuide-AI
npm ci
npm run dev          # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run lint` | Type check (`tsc --noEmit`) |
| `npm test` | Unit checks (`scripts/check.ts`) |
| `npm run eval` | Scores the symptom checker, the vet assistant and the help assistant on the labelled sets in `ml/eval/` |
| `npm run build` | Production build in `dist/` |
| `npm run preview` | Serves the production build |
| `npm run smoke` | Headless Chrome smoke test of the built app |
| `npm run e2e` | Playwright journeys against the production build. Run `npx playwright install chromium` once first |

What each command covers, the optional environment variables, CI and deploying are in the [development guide](docs/development.md). Retraining the models is in [docs/machine-learning.md](docs/machine-learning.md#training-and-evaluation).

## Project layout

```
App.tsx                 intro, routes, database bootstrap, alerts loop
components/             screens and shared UI (ui.tsx, Shell.tsx, RecordSection.tsx)
lib/                    db, schema, alerts, care plan, models, nutrition, retrieval, offline content builders
data/                   breed facts, care notes, grooming guides, skin-condition care text
public/models/          trained models and their metadata
public/media/           welcome video and images
public/sw.js            offline cache
scripts/check.ts        unit checks (npm run check)
scripts/eval_*.ts       triage and vet assistant evaluation (npm run eval)
scripts/smoke.mjs       headless Chrome smoke test of the build (npm run smoke)
e2e/                    Playwright journeys (npm run e2e)
ml/eval/                labelled owner descriptions and questions
ml/                     training, evaluation and export scripts (Python)
cloudflare/             build step and worker for the live site
docs/                   diagrams, guides, threat model, screenshots
```

## Data and licences

- **Code:** [MIT](LICENSE).
- **Breed model:** trained on the Oxford-IIIT Pet dataset with DINOv2 weights (Apache 2.0). The model files are shared under CC BY-SA 4.0.
- **Skin model:** trained on the sanjayS059/Pet_disease dataset (card says MIT; mixed provenance, research and demo use) with DINOv2 weights.
- **Symptom model:** trained on karenwky/pet-health-symptoms-dataset (MIT, text written by a language model).
- **Your data:** stored only in your browser, without encryption. Nothing is uploaded. See [privacy and security](docs/privacy.md).

Full terms are in [LICENSE-DATA.md](LICENSE-DATA.md), provenance in [ml/DATASETS.md](ml/DATASETS.md), and the sources of the care notes, breed notes, fonts, photos and video in [docs/credits.md](docs/credits.md).

## Limitations

- Reminders and notifications only work while the app is open; there is no server.
- Data stays in one browser. Moving to another device means a backup file. Anyone using the same browser sees the same pets.
- Stored data is not encrypted.
- Photo checks cover 37 cat and dog breeds and four groups of skin problem.
- The obvious next step for the symptom checker is an urgency model trained on real owner descriptions, in place of the
  word list. The skin model needs more photos.
- Roadmap: descriptions in Hindi and Telugu for the symptom checker (today it reads English only), more skin photos,
  and a re-run of the training pipeline on current Python so the pinned training libraries can be updated.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), the [changelog](CHANGELOG.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues as described in [SECURITY.md](SECURITY.md). To cite the project, see [CITATION.cff](CITATION.cff) (Nikshith Nooka, Malla Reddy University).

## Licence

[MIT](LICENSE)
