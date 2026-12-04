# PetGuide AI

A pet care app that runs entirely in your browser. Breed recognition, skin-photo checks and symptom triage use small models that run on your device; your pet's profile, health log and reminders are stored only in your browser. No account, no API key, no server.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![CI](https://github.com/nikshith-nooka/PetGuide-AI/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/nikshith-nooka/PetGuide-AI/actions/workflows/ci.yml)

> PetGuide is for information only. It is not a substitute for a licensed veterinarian. The models make mistakes, and the app says how confident they are. If your pet has trouble breathing, collapses, has a seizure, may have eaten something toxic or is bleeding heavily, go to an emergency vet now.

## What it does

| Screen | Path | What happens |
|---|---|---|
| Create profile | `/create-profile` | Take or upload a photo; an on-device image model suggests the breed (or pick it by hand) |
| Dashboard | `/dashboard` | Pet card with age, weight and profile completeness, today's alerts, quick actions, recent activity |
| Pet profile | `/pet-profile` | Details, photo, birthday and age, weight log with a chart, health timeline, backup / restore / delete |
| Health log | `/health-log` | Medications (with dose times), vaccinations, vet visits and meals |
| Reminders | `/reminders` | One-off or repeating reminders, plus everything currently due |
| Symptom checker | `/symptom-checker` | Describe symptoms in your own words; a text classifier plus emergency keyword rules give a triage level |
| Skin scanner | `/skin-scanner` | Photo check for common skin conditions with top-3 confidence; low-confidence results are labelled unsure |
| Vet assistant | `/vet-assistant` | Searches a built-in set of care notes (diet, grooming, toxic foods, training) |
| Nutrition | `/nutrition-planner` | Daily calories (RER x life-stage factor) and portions; prefilled from the profile, plans can be saved |
| Grooming | `/grooming-guides` | Step-by-step guides for the pet's coat type |
| Vet finder | `/vet-finder` | Saved clinics (offline) and map-search links (the one feature that needs internet) |
| Lost & found | `/lost-and-found` | Printable poster prefilled with the pet's name, breed, photo and microchip |
| Pet library | `/pet-library` | Care profiles for 66 species and breeds |
| Data & model | `/data-and-model` | Test accuracy of each model and the labels you've corrected, exportable for retraining |

### Alerts

Alert rules are pure functions in `lib/alerts.ts`, tested with fixed dates. They run when the app opens and every minute while it is open:

- a medication dose or reminder is due (overdue after an hour)
- a vaccination is due within 14 days or overdue
- weight changed by more than 10% within 30 days
- no weight logged for 30 days
- the same symptom category came up 3 or more times in 7 days
- an Emergency result in the last 24 hours shows a red banner with the saved vet's phone number

Alerts appear in the bell, as a toast, on the dashboard's Today card and, if you allow it, as a browser notification when the tab is in the background. **Notifications only fire while PetGuide is open in a tab.** There is no server, so nothing can wake the app when it's closed.

## Getting started

Requirements: Node.js 22.18 or newer (the test script runs TypeScript directly with Node's type stripping).

```bash
git clone https://github.com/nikshith-nooka/PetGuide-AI.git
cd PetGuide-AI
npm ci
npm run dev          # http://localhost:3000
```

No environment variables are needed to run the app. The trained models are committed under `public/models/`.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run lint` | Type-check (`tsc --noEmit`) |
| `npm run check` | Unit checks: symptom model, nutrition maths, retrieval, validation, alert rules, database CRUD, cascade delete and undo, migration, backup checksum |
| `npm run build` | Production build in `dist/` |
| `npm run preview` | Serve the production build (the service worker only registers here, not in dev) |

The build is a static site. Any static host works as long as unknown paths fall back to `index.html` (the app uses real URLs like `/health-log`).

## Architecture

```
Browser
├── React 19 UI (Vite, Tailwind)          components/
│   ├── Shell: sidebar / bottom tabs, pet switcher, alert bell, emergency banner
│   └── one component per screen; routing is the History API in App.tsx (no router library)
├── On-device models                      lib/imageModel.ts, lib/symptomModel.ts
│   ├── image models: ONNX, run with onnxruntime-web (WASM)
│   └── symptom model: logistic regression exported to JSON, run in plain TypeScript
├── Local database (IndexedDB via Dexie)  lib/db.ts, lib/schema.ts
└── Alerts engine (pure functions)        lib/alerts.ts
Service worker (production)               public/sw.js
```

### Models are configured by their metadata

The app reads `public/models/breeds.json` and `public/models/skin.json` and uses whatever they describe: class list, input size (`input: [1, 3, H, W]`, so 224 or 384 both work), normalisation `mean`/`std`, centre `crop` fraction and the `unsure_below` threshold. Tensor names come from the ONNX file. A retrained model can be dropped in without code changes.

How the models were trained and evaluated (datasets, splits, accuracy, confusion matrices, comparison with a hosted model) is in `ml/` and the reports in `ml/reports/`.

### Data integrity

All records live in one IndexedDB database. Everything goes through `lib/db.ts`, and it enforces these rules:

- **Validation on every write.** `lib/schema.ts` checks every create, update, import and migration. Form errors come from the same rules, so the UI and the database never disagree.
- **Timestamps.** Every record has an `id`, `createdAt` and `updatedAt`.
- **Transactions.** Multi-table writes run in one transaction: a create plus its audit entry, a cascade delete, a migration, an import.
- **Referential integrity.** A record can't point at a pet that doesn't exist. Deleting a pet also deletes everything that belongs to it, and the delete can be undone.
- **Audit log.** An append-only `audit` table records every create, update, delete, import and migration.
- **Versioned schema.** The schema is versioned with Dexie (`version(1)`). Changes add a new version with an upgrade function; old versions are never edited.
- **Backups.** A backup is a JSON file with the schema version and a SHA-256 checksum over canonical (sorted-key) JSON. On restore the app checks the format, version and checksum, then every row and every pet reference. It shows a dry-run preview of what would be added or replaced before writing anything.
- **Migration.** On first run, data from the earlier localStorage version is copied into the database once, then the old keys are removed.
- **No made-up data.** The only exception is an optional, clearly labelled sample pet you can load from the empty profile screen.

### Project layout

```
App.tsx                 routes, database bootstrap, alerts loop
components/             screens and shared UI (ui.tsx, Shell.tsx, RecordSection.tsx)
lib/                    db, schema, alerts, models, nutrition, retrieval, offline content builders
data/                   breed facts, care notes, grooming guides, skin-condition care text
public/models/          trained models and their metadata
public/media/           welcome video and images
public/sw.js            offline cache
scripts/check.ts        unit checks (npm run check)
ml/                     training, evaluation and export scripts (Python)
```

## Privacy

Everything stays in your browser: profiles, photos, records, labels. Nothing is uploaded. **Download backup** on the profile page saves a copy, and **Delete all my data** wipes it all. The vet finder's map links open Google Maps or OpenStreetMap in a new tab, which sends your search (or location, if you choose "near me") to that site.

## Media credits

| File (`public/media/`) | Source | Author | Licence |
|---|---|---|---|
| `welcome.mp4`, `welcome-poster.jpg` | [Two poodles playing](https://commons.wikimedia.org/wiki/File:Two_poodles_playing.ogv) (Wikimedia Commons, originally on Flickr as "Theo 'n' Bruno at play!"). Re-encoded to H.264 at 1280 px with light denoising and no audio; the poster is a frame from the clip. | Living in Monrovia (A W) | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| `collage-parrot.jpg` | [Ara ararauna portrait Rhodes](https://commons.wikimedia.org/wiki/File:Ara_ararauna_portrait_Rhodes.jpg) (Wikimedia Commons), resized to 1280 px | Jebulon | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `collage-dog.jpg`, `collage-cat.jpg`, `collage-rabbit.jpg` | [Pexels](https://www.pexels.com/) photos 1108099, 45201 and 4001296, resized | Pexels contributors | [Pexels licence](https://www.pexels.com/license/) |

The modified video is shared under the same CC BY-SA 2.0 licence as the original.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Please also read the [Code of Conduct](CODE_OF_CONDUCT.md), and report security issues as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
