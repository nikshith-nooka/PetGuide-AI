# PetGuide AI

![PetGuide AI: your pet's care in one place, kept on your device](docs/banner.svg)

**A pet-care companion that runs in your browser: records, reminders, a care plan, and an urgency check when something seems off.**

PetGuide keeps everything about your pet's care in one calm place: their profile, health records, weights, reminders
and a care plan made for them. When something seems off, it helps you judge how urgent it is and points you to a vet
when it matters. It works in your browser, keeps working without internet after the first visit, and keeps your pets'
details on your own device.

**Live site:** https://petguide.nikshith.cv

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![CI](https://github.com/nikshith-nooka/PetGuide-AI/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/nikshith-nooka/PetGuide-AI/actions/workflows/ci.yml)
[![Live](https://img.shields.io/badge/live-petguide.nikshith.cv-B5530D.svg)](https://petguide.nikshith.cv)

> **PetGuide gives general information, not a diagnosis. If you are worried about your pet, contact a vet.** If your pet
> has trouble breathing, collapses, has a seizure, may have eaten something toxic or is bleeding heavily, go to an
> emergency vet now. PetGuide can be wrong, and it says how sure it is.

![PetGuide home screen on a desktop, showing the sample pet Biscuit with today's care, what is coming up and the care plan](docs/screenshots/desktop-light-dashboard.webp)

## What it does

- Keeps your pet's profile, health records, weights and reminders in one place, on your device, with no account.
- Checks how urgent a symptom sounds, looking for emergency warning signs first, and tells you when to go to a vet.
- Finds a breed or checks a skin problem from a photo, with a model that runs in the browser.

## Features

| Feature | What you get |
|---|---|
| Profile and records | Medicines with dose times, vaccinations, vet visits, meals and a weight chart that gently flags a fast change |
| Care plan | Flea and worm prevention, teeth, coat, nails, exercise and check-ups, each with the reason and the care note it comes from; add any item to your reminders in one tap |
| Reminders and notifications | Overdue, today and coming up, with snooze |
| Symptom checker | Describe what you notice in your own words. Emergency warning signs are checked first, then home care, a vet visit soon or a vet now. "Not vomiting" is understood; when in doubt it errs towards the vet. English only, and it says so when it can't read a description |
| Photo checks | Your dog's or cat's breed from a photo, or a skin problem, on your device |
| Vet assistant and care guides | Everyday questions answered from built-in care notes, with the note shown |
| Help with PetGuide | Questions about the app itself (Settings), answered from its own help text, offline, with a *Report a problem* link |
| Breed explorer | 58 dog and cat breeds to filter, compare and match to yours |
| Lost-pet poster | Made from your pet's profile, with only the contact details you choose; print, save or share it |
| Nutrition, grooming, vet finder | Daily portions, step-by-step grooming and links to vets near you |
| No accounts | Several pets per browser, all kept on the device; *Your data* shows what's stored and deletes it all. Light and dark themes, and it installs like an app |

## Screenshots

All screenshots show the clearly labelled sample pet "Biscuit (sample)" (*Load a sample pet* on the pet profile), whose details are made up.

| Desktop | Phone |
|---|---|
| ![Care plan with reasons and quoted care notes](docs/screenshots/desktop-light-care-plan.webp) | ![Home screen on a phone](docs/screenshots/phone-light-dashboard.webp) |
| ![Symptom checker with an emergency result telling the owner to go to a vet now](docs/screenshots/desktop-light-symptom-checker.webp) | ![Symptom checker on a phone, with an emergency result](docs/screenshots/phone-light-symptom-checker.webp) |
| ![Pet profile with the weight chart](docs/screenshots/desktop-light-pet-profile.webp) | ![Reminders on a phone](docs/screenshots/phone-light-reminders.webp) |
| ![Breed explorer with breeds like the sample beagle](docs/screenshots/desktop-light-breeds.webp) | ![Your data on a phone](docs/screenshots/phone-light-your-data.webp) |
| ![Health records](docs/screenshots/desktop-light-health-log.webp) | ![Home screen on a phone, dark theme](docs/screenshots/phone-dark-dashboard.webp) |
| ![Home screen, dark theme](docs/screenshots/desktop-dark-dashboard.webp) | ![Care plan on a phone, dark theme](docs/screenshots/phone-dark-care-plan.webp) |
| ![Vet assistant answering which foods are toxic, dark theme](docs/screenshots/desktop-dark-vet-assistant.webp) | ![Notifications, dark theme](docs/screenshots/desktop-dark-notifications.webp) |

## Privacy

Nothing leaves your device unless you choose to send it. Profiles, photos, records and reminders are stored only in
this browser; there is no server and no account in the cloud. You decide when something leaves: downloading a backup,
saving or sharing a poster, or opening a map link (which sends your search to Google Maps or OpenStreetMap). The data is
not encrypted, so anyone who can open this browser's storage can read it. Details are in [Privacy](#privacy-details)
and the [threat model](docs/security.md).

## Quick start

```bash
git clone https://github.com/nikshith-nooka/PetGuide-AI.git
cd PetGuide-AI
npm ci
npm run dev          # http://localhost:3000
```

Node.js 22.18 or newer. No API key or environment variables. More commands are under [Getting started](#getting-started).

## Measured, not claimed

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

## Deploying

The build is a static site: `npm run build` writes `dist/`, and any static host works if unknown paths fall back to
`index.html`. The live site is a Cloudflare Workers static site: `npm run deploy` builds it, prepares `.cloudflare/` and publishes it
with Wrangler (needs the owner's Cloudflare login; see [cloudflare/README.md](cloudflare/README.md)). `cloudflare/worker.js` joins
the two model files that are over Cloudflare's 25 MiB limit and answers missing files and unknown addresses with a 404 (an
unknown address gets the app's "not found" page). Each release is tagged with the commit it was built from
(`npx wrangler@4 deployments list --name nikshith-petguide`).
[docs/deploy.md](docs/deploy.md) covers GitHub Pages under a sub-path (`BASE_PATH=/PetGuide-AI/`), what Pages can't do,
rollback, and an optional nginx container. Nothing is deployed automatically.

## For developers

### Screens

| Screen | Path | What happens |
|---|---|---|
| Welcome | `/` | The intro video the first time, then straight into the app (there are no accounts) |
| Add a pet | `/add-pet` | Short onboarding: name and species, then breed (typed, or found from a photo), age, weight, care needs. Every step after the name can be skipped and edited later |
| Home | `/dashboard` | The pet's ID tag, my pets, quick actions, today's care, the top of the care plan, recent updates, what's coming up and recent activity |
| Care plan | `/care-plan` | Routines for this pet, each with the reason and the care note or breed note it comes from. Add one to reminders or set it aside; see what PetGuide knows about the pet and reset it |
| Pet profile | `/pet-profile` | Details, photo, activity level and care needs, weight log with a chart and a gentle flag on fast change, breed facts, care history, backup and remove |
| Health records | `/health-log` | Medications (with dose times), vaccinations, vet visits and meals |
| Reminders | `/reminders` | One-off or repeating reminders, plus everything currently due |
| Vets and appointments | `/vet-finder` | Upcoming vet appointments you enter, saved clinics, emergency steps and map-search links (the one part that needs internet) |
| Symptom checker | `/symptom-checker` | Describe symptoms in your own words; PetGuide matches them against hundreds of example descriptions and checks for emergency warning signs to give an urgency level. Saying a sign is absent ("not vomiting") is understood, but when in doubt it still escalates. The pet's age is taken into account |
| Skin scanner | `/skin-scanner` | Photo check for common skin conditions with top-3 confidence; low-confidence results are labelled unsure |
| Vet assistant | `/vet-assistant` | Searches a built-in set of care notes (diet, grooming, toxic foods, training), understands everyday words and ranks notes for the pet's species |
| Nutrition | `/nutrition-planner` | Daily calories (RER x life-stage factor) and portions, prefilled from the profile |
| Grooming | `/grooming-guides` | Step-by-step guides for the pet's coat type |
| Lost and found | `/lost-and-found` | Poster built from the profile (photo, name, breed, markings, last seen). You pick which contact details go on it; print it, save it as an image or share it. Nothing is sent anywhere |
| Breed explorer | `/breeds` | 58 dog and cat breeds: search and filter by species, size, coat, energy and care needs, details with the sentence each fact comes from, compare up to 3, and breeds like yours. What the notes don't say shows as missing |
| Care guides | `/care-guides` | The care notes by topic (nutrition, grooming, dental, parasites, vaccinations, behaviour, senior care, first aid) and species, each linked to related care-plan items and the vet assistant |
| Pet library | `/pet-library` | Care profiles for 66 species and breeds |
| Notifications | `/notifications` | Everything for all your pets, grouped into overdue, today and coming up, with mark done and snooze; then what changed recently |
| Settings | `/settings` | Light / dark / device theme, notification permission, offline downloads and storage |
| Your data | `/your-data` | How many pets and records are kept in this browser; download a backup, restore one, or delete everything |
| Data and models | `/data-and-model` | Test accuracy of each model and the labels you've corrected, exportable for retraining |

The app never diagnoses. Every health screen says it is general information, and the symptom checker and skin scanner list the signs that mean "go to a vet now".

### No accounts, and onboarding

- There is no sign-in and no password. Everything is kept in one database in this browser (`petguide`), with as many pets as you like. **The data is not encrypted**: anyone using this browser, or able to open its storage, can read it. See [docs/security.md](docs/security.md).
- Until December 2026 PetGuide had local accounts. A browser that still has them gets every account's pets moved into the one database on its next visit, then the account databases and their password hashes are deleted (`foldOldAccounts` in `lib/db.ts`, tested in `scripts/check.ts`). If a move fails, nothing is deleted.
- *Your data* (`/your-data`) lists what's stored and has backup, restore and *Delete all my data*.
- What you enter in onboarding is used: life stage and activity set the nutrition defaults, care needs and breed pick the care recommendations, age adds a warning sign in the symptom checker for very young and old pets (`lib/personalize.ts`, tested in `scripts/check.ts`).

### Care plan

`lib/carePlan.ts` builds each pet's plan from its species, breed, age, weights, care needs, records and reminders: vaccination gaps and overdue boosters, flea, tick and worm prevention, tooth brushing, coat care for the breed's coat type, nail trims, exercise, check-ups (twice a year for seniors) and weigh-ins.

- **Every item says why** ("Because Luna is a 14-year-old Persian cat…") **and where the advice comes from**: a sentence quoted word for word from the built-in care notes (`data/vetKnowledge.ts`), or the breed notes in `data/breeds.ts`. A test builds the plan for every breed and life stage and fails if any citation no longer matches its note.
- **Add reminder** creates a real reminder; **Not for us** hides the item. A matching reminder you already have marks an item as in place.
- **It learns from you.** An overdue reminder in an area moves that area up; three or more completed reminders move it down. *What PetGuide knows about <pet>* lists what the plan was built from, what you added and what you hid, with a reset.
- The answers are stored per pet in the `carePrefs` table, so they are in backups and removed by *Delete all my data* and when the pet is removed.
- There is no healthy-weight band on the weight chart: the breed notes in the repository don't include weight ranges, and PetGuide doesn't invent them.

### Alerts

Alert rules are pure functions in `lib/alerts.ts`, tested with fixed dates. They run when the app opens and every minute while it is open:

- a medication dose or reminder is due (overdue after an hour)
- a vaccination is due within 14 days or overdue
- weight changed by more than 10% within 30 days, or by more than 2% a week over at least two weeks (faster than the slow loss the care notes recommend)
- no weight logged for 30 days
- the same symptom category came up 3 or more times in 7 days
- an Emergency result in the last 24 hours shows a red banner with the saved vet's phone number

Repeating reminders can be daily, weekly, monthly, every 3 months (adult deworming) or yearly.

Alerts appear in the bell, as a toast, on the dashboard's Today card, in the notifications centre (overdue, today, coming up; snooze for an hour or until 9:00, labelled "Today 9:00" when it's after midnight and before 9, except emergencies) and, if you allow it, as a browser notification when the tab is in the background. **Notifications only fire while PetGuide is open in a tab.** There is no server, so nothing can wake the app when it's closed.

## Getting started

Requirements: Node.js 22.18 or newer (the test script runs TypeScript directly with Node's type stripping).

```bash
git clone https://github.com/nikshith-nooka/PetGuide-AI.git
cd PetGuide-AI
npm ci
npm run dev          # http://localhost:3000
```

No environment variables or API keys are needed. These are optional: `BASE_PATH` (sub-path for a build), `E2E_PORT`
(default 4632), `SMOKE_PORT` (default 4631), `SMOKE_URL` and `CHROME_PATH` for the tests. The trained models are
committed under `public/models/`.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run lint` | Type-check (`tsc --noEmit`) |
| `npm test` | Unit checks (same as `npm run check`): symptom model, every emergency description in the triage set, nutrition maths, retrieval, validation, alert rules, notification groups, weight rules, the care plan and its citations, routes, onboarding, personalisation, accounts, a two-pet journey with logout and login, database CRUD, cascade delete and undo, migration, backup checksum, data written by older versions (`scripts/fixtures/legacy.json`), the security checks (password stored nowhere, wrong-password wait, 18 malicious backup files, script-tag names, no HTML sinks, photo checks, no uploads, delete-all leaves no trace, the service worker), and the intro guard |
| `npm run test:ci` | The unit checks with line coverage and JUnit XML in `reports/` (what CI runs) |
| `npm run eval` | Scores the symptom checker, the vet assistant and the help assistant on their labelled sets (`ml/eval/`) |
| `npm run build` | Production build in `dist/`. `BASE_PATH=/PetGuide-AI/ npm run build` builds for a sub-path such as GitHub Pages |
| `npm run preview` | Serve the production build (the service worker and the Content Security Policy only apply here, not in dev) |
| `npm run check:size` | Size budget for `dist/`: first visit, largest file, whole site |
| `npm run smoke` | Headless Chrome over the built app: intro video, a photo check, a symptom check, an offline reload; fails on console errors, failed loads or CSP violations |
| `npm run e2e` | Playwright journeys (`e2e/`) on desktop and a Pixel 7 profile against the production build: the intro, unknown addresses, onboarding, records and weights, the care plan and snoozes, the symptom checker, the vet assistant, the breed explorer, the poster, a photo check, backup and restore, the help assistant, offline use with the server stopped, axe on every screen in light and dark, and screenshot comparison of five screens (Linux baselines). Run `npx playwright install chromium` once first |

CI runs on every push and pull request, with read-only permissions: type check, unit checks and `npm audit --omit=dev --audit-level=high`, the evals (failing below 100% red-flag recall), and a build for the GitHub Pages sub-path with the size budget, uploaded as an artifact and smoke-tested in headless Chrome, and the Playwright journeys with a cached Chromium (the report is uploaded only when a test fails). Dependabot proposes npm and Actions updates weekly, grouped, against `dev`.

The build is a static site. Any static host works as long as unknown paths fall back to `index.html` (the app uses real URLs like `/health-log`). See [Deploying](#deploying).

## Offline and install

After the first visit everything works without internet except map links. `public/sw.js` is the service worker; a small plugin in `vite.config.ts` writes the list of files to precache into it at build time (the app shell, every hashed script and style, the fonts, the app icons, the intro video and poster, and the model descriptions): 57 files, 11.0 MiB. A new build gets a new cache name, the page shows "A new version of PetGuide is ready" with an Update button, and old caches are removed. vite-plugin-pwa was not used: the existing worker plus about 40 lines of build plugin does the same job without a new dependency.

The photo checks are too big to precache, so they are saved the first time they're used, with progress and size shown: breed recognition 23 MB, skin check 56 MB, high-accuracy breeds 57 MB, plus the 15 MB image engine they share. *Settings, Offline and storage* downloads or removes each one and shows the space used. Offline and not saved, a photo check says plainly that it needs a one-time download. An install card appears on home and in Settings when the browser offers installation.

### Content Security Policy

The production build carries this policy as a meta tag (`vite.config.ts`):

```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'sha256-<theme script>'; style-src 'self';
img-src 'self' data: blob:; media-src 'self'; font-src 'self' data:; connect-src 'self';
worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'
```

- `wasm-unsafe-eval` lets the on-device image models compile WebAssembly; no JavaScript `eval`.
- The one inline script (it sets the theme before first paint to avoid a flash) is allowed by its hash, computed at build time.
- `data:` and `blob:` images are pet photos and the saved poster; `data:` fonts are small fonts the build inlines.
- The Cloudflare build adds what a meta tag can't carry: `frame-ancestors 'none'`, HSTS, `nosniff`, `no-referrer` and cross-origin isolation (`cloudflare/prepare.mjs`).
- Nothing is loaded from another origin. A walk through every screen, plus a photo check, recorded no violations.

The full threat model (what is stored where, what leaves the device, attackers and mitigations) is in [docs/security.md](docs/security.md).

## Architecture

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

### AI map

| Feature | Kind | What actually runs | Online/offline | Result (linked to its report) |
|---|---|---|---|---|
| Emergency warning signs | Rules | Word list in `lib/symptomModel.ts`; any match forces *Emergency* | Offline | 92 of 92 emergency descriptions caught ([triage report](ml/reports/triage_eval.md)) |
| Symptom urgency | Ours | char n-gram classifier trained in `ml/train_symptoms.py`, scored in TypeScript | Offline | 89.3% right urgency on 159 descriptions ([triage report](ml/reports/triage_eval.md)) |
| Breed from a photo | Ours on a pretrained backbone | DINOv2 ViT-S/14 (pretrained) + a linear head we trained, int8 ONNX in onnxruntime-web | Offline after a one-time download | 94.6% vs 2.7% always-the-commonest ([breed report](ml/reports/breeds.md), [metrics](ml/metrics.json)) |
| Skin photo check | Ours on a pretrained backbone | DINOv2 + a head trained on a small public set | Offline after a one-time download | 72.9% on 48 photos vs 18.8% commonest ([skin report](ml/reports/skin.md)) |
| Vet assistant | Retrieval | BM25 over `data/vetKnowledge.ts` | Offline | right note shown for 95.5% of 88 questions ([assistant report](ml/reports/assistant_eval.md)) |
| Help with PetGuide | Retrieval | BM25 over `data/appHelp.ts` | Offline | 20/20 tuning questions, 9/10 held-out, 0/6 off-topic answered (`node scripts/eval_help.ts`, [questions](ml/eval/help_questions.json)) |
| Gemini or any hosted model | Not used | Nothing is sent to an online AI service | n/a | n/a |

![PetGuide AI architecture: React screens, symptom and photo checks, IndexedDB, Cache Storage and the service worker run in the browser; Cloudflare Workers serves the static files and joins the split model files; map links open Google Maps or OpenStreetMap](docs/architecture.svg)

*Everything inside the box runs in the browser. There is no server API: the only network traffic is same-origin static files and the vet finder's map links.*

![A skin photo check step by step: the photo is checked, the model is read from Cache Storage or downloaded once from Cloudflare, the check runs on the device, and the scan is saved in IndexedDB](docs/photo-check.svg)

*A skin photo check. The default breed check works the same way, except that its 23 MB model is small enough to be served as one plain file.*

| Part | Where | What it does |
|---|---|---|
| UI | `App.tsx`, `components/` | React 19 + Vite + Tailwind. One component per screen; routing is the History API (`lib/routes.ts`, no router library) |
| Image models | `lib/imageModel.ts` | Fetches `<model>.json` and `<model>.onnx` once and runs them with onnxruntime-web (WASM) |
| Symptom triage | `lib/symptomModel.ts` | Fetches `symptoms_v2.json` (falls back to `symptoms.json`), scores text in plain TypeScript, keyword red flags force Emergency |
| Offline content | `lib/retrieval.ts`, `lib/nutrition.ts`, `data/` | BM25 search over built-in care notes; calorie and portion maths |
| Alerts engine | `lib/alerts.ts` | Pure functions over the records, run on every data change and once a minute |
| Local database | `lib/db.ts`, `lib/schema.ts` | IndexedDB via Dexie; validated, timestamped and audited writes (see below) |
| Service worker | `public/sw.js` | Production only. Cache-first for pages and files, network on a miss; saved photo models are served from their own cache |
| ML pipeline | `ml/` | Offline Python training; writes `public/models/`. Takes the feedback file exported from *Data and models* |

### Models are configured by their metadata

The app reads `public/models/breeds.json` (or `breeds_hq.json`) and `public/models/skin.json` and uses whatever they describe: class list, input size (`input: [1, 3, H, W]`, so 224 or 384 both work), normalisation `mean`/`std`, centre `crop` fraction and the `unsure_below` threshold. Tensor names come from the ONNX file. A retrained model can be dropped in without code changes.

How the models were trained and evaluated (datasets, splits, accuracy, confusion matrices, comparison with a hosted model) is in `ml/` and the reports in `ml/reports/`.

### Data integrity

All records live in one IndexedDB database. Everything goes through `lib/db.ts`, and it enforces these rules:

- **Validation on every write.** `lib/schema.ts` checks every create, update, import and migration. Form errors come from the same rules, so the UI and the database never disagree.
- **Timestamps.** Every record has an `id`, `createdAt` and `updatedAt`.
- **Transactions.** Multi-table writes run in one transaction: a create plus its audit entry, a cascade delete, a migration, an import.
- **Referential integrity.** A record can't point at a pet that doesn't exist. Deleting a pet also deletes everything that belongs to it, and the delete can be undone.
- **Audit log.** An append-only `audit` table records every create, update, delete, import and migration.
- **Versioned schema.** The schema is versioned with Dexie (now `version(2)`, which added `carePrefs`). Changes add a new version; old versions are never edited. Backups from version 1 still restore.
- **Backups.** A backup is a JSON file with the schema version and a SHA-256 checksum over canonical (sorted-key) JSON. On restore the app refuses files over 50 MB or 50,000 records, any field or record kind a backup doesn't have, wrong types and over-long text, then checks the version and checksum, every row and every pet reference. It shows a dry-run preview of what would be added or replaced, then writes everything in one transaction or nothing. The checksum catches damage, not forgery: anyone can recompute it.
- **Migration.** On first run, data from the earlier localStorage version is copied into the database once, then the old keys are removed.
- **No made-up data.** The only exception is an optional, clearly labelled sample pet you can load from the empty profile screen.

### Project layout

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
docs/                   diagrams, deploy guide, threat model, screenshots
```

## Design

- Ledger, the design shared by these portfolio apps: neutral greys with one orange accent (`#B4520E`, `#F08942` in dark mode). Light and dark themes (Settings, or match the device).
- Every text and fill pair the screens use is checked against WCAG AA (4.5:1) in both modes by `npm test`. Errors always show an icon with the words, never colour alone.
- Type: IBM Plex Sans, with Plex Mono for figures, bundled with the app.
- Phones get a bottom tab bar (Home, Records, Health, Care, More); wider screens get a sidebar.
- Every screen has loading, empty and error states. Buttons and links have visible focus, and motion respects reduced-motion settings.
- Tokens are written as CSS variables by `tailwind.config.js` (light, dark, and `.theme-light` for the printed poster and toasts).

**The intro is frozen.** The welcome video screen (`components/Welcome.tsx`, `components/icons/PawPrintIcon.tsx`, `public/media/welcome.mp4`, `public/media/welcome-poster.jpg`, the `intro:start`/`intro:end` block in `index.css` and the `fade-in` animation in `tailwind.config.js`) is guarded by SHA-256 hashes in `scripts/check.ts`. Changing any of it fails the tests.

## Machine learning

All models are trained from public data with the scripts in `ml/`, and run in the browser. Every number
below was measured: selection used val (breeds) or nested group cross-validation (skin, symptoms), and each
test split was scored once, after the choice was frozen. The exported files were then scored as the browser
runs them (`ml/evaluate.py`).

| model file | what it is | size | test accuracy | WASM latency* |
|---|---|---|---|---|
| `breeds.onnx` (default) | DINOv2 ViT-S/14 + linear head, int8 | 23 MB | 0.946 (top-3 0.994), 3,669 images | 229 ms |
| `breeds_hq.onnx` (optional) | DINOv2 ViT-B/14 + linear head, 4-bit weights | 57 MB | 0.952 (top-3 0.997) | 899 ms |
| `skin.onnx` | DINOv2 ViT-B/14 + linear head, 4-bit weights | 56 MB | 0.729 on 48 photos; nested CV 0.642 +- 0.054 | 909 ms |
| `symptoms.json` | TF-IDF words + logistic regression | 255 kB | 0.797 (top-3 0.970), 300 sentences | plain TS |
| `symptoms_v2.json` | TF-IDF words + char n-grams + linear SVM | 1.45 MB | 0.833 (top-3 0.973) | plain TS |

\* Median of 20 runs with the app's own `onnxruntime-web` WASM build, single-threaded, desktop Apple
silicon (`node ml/bench_latency.mjs`). The previous EfficientNet-B0 breed model ran in 28 ms at 0.923 test
accuracy. The new default trades about 0.2 s per photo for +2.3 points. Phones will be slower.

**Oxford-IIIT Pet benchmark, published numbers vs ours.** Ours are linear probes on frozen features, test
mean per-class accuracy, fp32.

| model | setup | published | ours |
|---|---|---|---|
| ResNet-50 | fine-tuned (Kornblith et al. 2019, Table I.1) | 92.5 | - |
| EfficientNet-B4 / B6 | fine-tuned (Tan & Le 2019, Table 5) | 94.8 / 95.4 | - |
| ViT-B/16, ImageNet-21k | fine-tuned at 384 (Dosovitskiy et al. 2021, Table 5) | 94.4 | - |
| BiT-L (JFT-300M) | fine-tuned (Kolesnikov et al. 2020) | 96.6 | - |
| ViT-H/14 (JFT-300M) | fine-tuned (Dosovitskiy et al. 2021, Table 2) | 97.6 | - |
| CLIP ViT-L/14@336 | linear probe (Radford et al. 2021, Table 10) | 95.1 | 94.3 |
| DINOv2 ViT-S/14 | linear probe (Oquab et al. 2023, Table 8) | 95.1 | 94.6 |
| DINOv2 ViT-B/14 | linear probe | 96.2 | 95.7 |
| DINOv2 ViT-L/14 | linear probe | 96.6 | 95.9 |
| DINOv2 ViT-g/14 | linear probe | 96.7 | 96.3 |

- Our probes are 0.4 to 0.8 points below the published probes for the same backbones. They are above the
  published fine-tuned ResNet, EfficientNet and ViT-B/16 (IN-21k) results.
- They do not reach the JFT-pretrained ViT-H, ViT-L or BiT-L models, which are not publicly available.
- Metric definitions differ slightly between papers (top-1 vs mean per-class); Pets is close to balanced, so
  the two differ by under 0.1 point for our models.
- Details are in [`ml/model_cards/`](ml/model_cards), and the datasets, licences and provenance in
  [`ml/DATASETS.md`](ml/DATASETS.md) and [`LICENSE-DATA.md`](LICENSE-DATA.md).

**Symptom checker and vet assistant, measured** (`npm run eval`; sets in `ml/eval/`, written by hand, not real
owners). Details and the caveats in [`ml/reports/triage_eval.md`](ml/reports/triage_eval.md) and
[`ml/reports/assistant_eval.md`](ml/reports/assistant_eval.md).

| | before | after |
|---|---|---|
| Red-flag recall, 92 emergency descriptions | 47.8% | **100%** (a held-back set scored 75% before its misses were fixed) |
| Negation set, 41 descriptions ("not breathing" vs "not vomiting"): red-flag recall | 85.7% | **100%** |
| Negation set: urgency accuracy / over-triage | 46.3% / 46.3% | **78.0% / 22.0%** (75.6% before the torn-nail rule) |
| Urgency accuracy, 159 descriptions | 59.1% | **89.3%** |
| Over-triage / under-triage | 6.3% / 34.6% | 6.3% / **4.4%** |
| Vet assistant top-1 / top-3, 88 questions | 89.8% / 94.3% | **95.5% / 100%** |
| Vet assistant answers that show a right note | 86.4% | **95.5%** |

`npm test` fails if any emergency description in the set stops escalating.

**In the browser** ([`ml/reports/browser_perf.md`](ml/reports/browser_perf.md)): the scanners start loading the
model when a photo is picked, so the first result after pressing the button took 241 ms instead of 551 ms (breeds)
and 719 ms instead of 1,135 ms (skin) locally; warm runs are about 0.2 s and 0.8 s. The entry bundle went from
629 kB to 478 kB (201 to 153 kB gzip), and home is usable in about 590 ms instead of 650 ms with 4x CPU and Fast 4G
throttling.

**Pipeline** (`bash ml/run_pipeline.sh` runs all of it; needs Python and the dataset downloads, not re-run in the December 2026 audit):

1. `download_data.py` downloads the datasets at pinned Hugging Face commits.
2. `preprocess.py` verifies every raw file against `ml/data_manifest.json` (SHA-256), cleans the data and
   makes leak-free splits.
3. `check_data.py` checks for corrupt images, label problems, class balance, exact and pHash
   near-duplicates across splits, and group leakage. It fails on hard errors.
4. `compare_symptoms.py` and `train_symptoms.py` build the text models.
5. `probe.py extract | select | test | export` builds the image models: frozen-feature extraction, selection
   on val/CV, one test pass, then ONNX export with PyTorch parity and quantised-accuracy checks.
6. `evaluate.py` scores the shipped files. `bench_latency.mjs` measures latency.

Seeds are fixed and package versions are pinned in `ml/requirements.txt`. Each selection, test and export
writes its config and metrics to `ml/reports/runs/`.

**Retraining with your corrections.**

1. In the app, open *Data and models* and export your confirmed and corrected labels
   (`petguide-feedback.json`).
2. Run `FEEDBACK=path/to/petguide-feedback.json SKIP_DOWNLOAD=1 bash ml/run_pipeline.sh`.
3. Feedback items are added to the training split only, so test numbers stay comparable between retrains.
   Labels outside a model's classes (a rabbit, say) are skipped and counted in `ml/reports/data_report.md`.
4. Review the new reports. If you are happy with them, commit `public/models/`.

**Known weaknesses.**

- The skin data is small: 249 photos after removing 137 multispectral frames that leaked across splits, and
  its 48-photo test set swings by 2 points per photo.
- The skin model's perfect "Healthy" recall probably reflects whole-dog photos vs close-ups.
- The symptom text is LLM-generated.
- The symptom model always picks one of its five areas, even for text that isn't about a pet; low scores are labelled
  unclear.
- Emergency detection is a word list (see [Measured, not claimed](#measured-not-claimed)).
- Oxford-IIIT Pet's official split has 21 test/train near-duplicate pairs.

## Limitations and roadmap

- Reminders and notifications only work while the app is open; there is no server.
- Data stays in one browser. Moving to another device means a backup file. Anyone using the same browser sees the same pets.
- Stored data is not encrypted.
- Photo checks cover 37 cat and dog breeds and four groups of skin problem.
- The obvious next step for the symptom checker is an urgency model trained on real owner descriptions, in place of the
  word list. The skin model needs more photos.
- Roadmap: descriptions in Hindi and Telugu for the symptom checker (today it reads English only), more skin photos,
  and a re-run of the training pipeline on current Python so the pinned training libraries can be updated.

## Security

The live site sends a Content Security Policy (in the page, plus `frame-ancestors 'none'` as a header), HSTS,
`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, a `Permissions-Policy` that allows only the camera
and location for this site, and cross-origin isolation headers (`cloudflare/prepare.mjs`). There is no server API and no
account. Report a vulnerability privately as described in [SECURITY.md](SECURITY.md); the threat model is in
[docs/security.md](docs/security.md).

## Privacy details

Everything stays in your browser: profiles, photos, records, labels. Nothing is uploaded. It is stored without encryption, so anyone with access to this browser's storage can read it, and a backup file can be read by anyone who has it. **Download backup** on *Your data* saves a copy, and **Delete all my data** wipes the pets, records, photos and settings (and, if you tick the box, the photo checks saved for offline use). Pet photos you add are stored as small images in the same local database. The vet finder's map links open Google Maps or OpenStreetMap in a new tab, which sends your search (or location, if you choose "near me") to that site.

## Licences and credits

- **Code:** [MIT](LICENSE).
- **Models** (`public/models/`), with full terms in [LICENSE-DATA.md](LICENSE-DATA.md) and provenance in
  [ml/DATASETS.md](ml/DATASETS.md):
  - breed recognition: trained on the Oxford-IIIT Pet dataset (Parkhi, Vedaldi, Zisserman and Jawahar, "Cats and
    Dogs", CVPR 2012) with DINOv2 weights (Apache 2.0); the model files are shared under CC BY-SA 4.0;
  - skin check: trained on the sanjayS059/Pet_disease dataset (card says MIT; mixed provenance, research and demo use)
    with DINOv2 weights (Apache 2.0);
  - symptom checker: trained on karenwky/pet-health-symptoms-dataset (MIT, text written by a language model).
- **Breed notes** (`data/breeds.ts`): summarised for this app from breed-club and veterinary breed-health references
  (AKC, The Kennel Club, CFA/TICA, UFAW genetic welfare pages). Typical ranges only.
- **Care notes** (`data/vetKnowledge.ts`): written for this app from widely published veterinary owner guidance (AVMA,
  WSAVA, ASPCA, RSPCA). The pet library profiles came with the original version of the app; their source isn't recorded.
- **Fonts:** Bricolage Grotesque, Atkinson Hyperlegible Next and Plus Jakarta Sans, bundled through Fontsource (SIL Open
  Font License).
- **Photos and video** (`public/media/`):

| File | Source | Author | Licence |
|---|---|---|---|
| `welcome.mp4`, `welcome-poster.jpg` | [Puppy Dogs on Grass](https://www.pexels.com/video/puppy-dogs-on-grass-11534028/) (Pexels, 4K original). First 16 seconds, re-encoded to H.264 at 2560×1440 with no audio; the poster is its first frame. | Pexels contributor | [Pexels License](https://www.pexels.com/license/) |
| `collage-parrot.jpg` | [Ara ararauna portrait Rhodes](https://commons.wikimedia.org/wiki/File:Ara_ararauna_portrait_Rhodes.jpg) (Wikimedia Commons), resized to 1280 px | Jebulon | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `collage-dog.jpg`, `collage-cat.jpg`, `collage-rabbit.jpg` | [Pexels](https://www.pexels.com/) photos 1108099, 45201 and 4001296, resized. Also used in onboarding and in the tests | Pexels contributors | [Pexels licence](https://www.pexels.com/license/) |

The screenshots in `docs/screenshots/` are of this app with made-up sample pets.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [changelog](CHANGELOG.md). Please also read the [Code of Conduct](CODE_OF_CONDUCT.md), and report security issues as described in [SECURITY.md](SECURITY.md).

## Citation

See [CITATION.cff](CITATION.cff) (Nikshith Nooka, Malla Reddy University).

## License

[MIT](LICENSE)
