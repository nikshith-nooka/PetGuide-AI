# Contributing to PetGuide AI

Thanks for helping. Bug reports, fixes, better care content and model improvements are all welcome. Please read the
[Code of Conduct](CODE_OF_CONDUCT.md), and report security problems privately as described in [SECURITY.md](SECURITY.md).

## Setting up

Node.js 22.18 or newer is needed (the test scripts run TypeScript directly with Node's type stripping; CI uses Node 24).

```bash
git clone https://github.com/nikshith-nooka/PetGuide-AI.git
cd PetGuide-AI
git checkout dev
npm ci
npm run dev        # http://localhost:3000
```

No environment variables or API keys are needed. The trained models are committed under `public/models/`.

## Tests

Run what CI runs before you open a pull request:

| Command | What it checks |
|---|---|
| `npm run lint` | Type check (`tsc --noEmit`) |
| `npm test` | Unit checks in `scripts/check.ts`: triage, care plan, alerts, database, backups, the old-accounts move, security, the intro guard |
| `npm run eval` | The symptom checker and vet assistant on their labelled sets in `ml/eval/`. Fails if red-flag recall drops below 100% |
| `npm run build` then `npm run check:size` | The production build and its size budget |
| `npm run smoke` | Headless Chrome over the built app (needs a local Chrome; `CHROME_PATH` picks one) |
| `npm run e2e` | Playwright journeys on desktop and a Pixel 7 profile against `vite build` + `vite preview` |

For the end-to-end tests, install the browser once with `npx playwright install chromium`. `npm run e2e` builds the app
and starts the preview server itself. `npx playwright test e2e/backup.spec.ts --project=desktop` runs one file;
`BASE_PATH=/PetGuide-AI/ npm run e2e` checks the sub-path build as CI does. The shared fixture in `e2e/fixtures.ts`
fails a test on any console error, page error or Content Security Policy violation; a test that expects some (going
offline) lists them with `allowErrors`. Reports and traces go to `playwright-report/` and `test-results/`, which are
never committed.

Every new behaviour gets a test: logic with a branch gets an assertion in `scripts/check.ts` (use fixed dates, not
`new Date()`), and a user-visible flow gets a Playwright check that asserts what the user sees.

## How the code is organised

- `App.tsx`: the intro, routes (History API, `lib/routes.ts`), database start-up and the alert loop.
- `components/`: one file per screen. Shared pieces live in `ui.tsx` (fields, buttons, modal, toasts), `Shell.tsx`
  (navigation, bell, pet switcher) and `RecordSection.tsx` (list + add/edit sheet + undoable delete).
- `lib/db.ts` and `lib/schema.ts`: the database. Every write goes through `create` / `update` / `remove`, which
  validate, timestamp and audit in one transaction.
- `lib/alerts.ts`, `lib/carePlan.ts`: pure functions. Pass `now` in; don't read the clock inside a rule.
- `ml/`: Python training and evaluation. See the reports in `ml/reports/`.

## Ground rules

- **The intro is frozen.** Don't change `components/Welcome.tsx`, `components/icons/PawPrintIcon.tsx`,
  `public/media/welcome.mp4`, `public/media/welcome-poster.jpg`, the `intro:start` to `intro:end` block in `index.css`
  or the `fade-in` animation in `tailwind.config.js`. `npm test` checks their SHA-256 hashes, and the e2e intro journey
  checks the rendered screen. Don't edit the guard or its hashes to make a change pass.
- **Changing the database schema:** add `this.version(N + 1).stores({...}).upgrade(...)` in `lib/db.ts`, bump
  `SCHEMA_VERSION`, and add a test in `scripts/check.ts`. Never edit an existing version.
- **New record fields:** add the type and its validation rule in `lib/schema.ts`. Forms show the rule's message inline,
  so write it for the user ("Weight must be more than 0 and under 200 kg").
- **Accessibility:** controls need a visible label or `aria-label`, touch targets at least 44 px, text contrast 4.5:1.
  Motion must respect `prefers-reduced-motion`.
- **Words in the app:** plain language, no machine-learning jargon. PetGuide gives general information, not a
  diagnosis, and emergency guidance always points to a vet. Numbers in the docs are measured, with the command that
  measured them.
- **No tracking, no new network calls** beyond what's already there (map links in the vet finder). Data stays on the
  device.

## Commits and branches

- **One file per commit.** Each commit changes exactly one file, so every change can be reviewed and reverted alone.
- **Conventional commit messages:** `type(scope): what changed`, for example `fix(lost): trim dashes from the saved
  poster file name`. Types used here: `feat`, `fix`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`, `style`.
- **`dev`, then `main`.** Branch from `dev` and open pull requests against `dev`. `main` only receives `dev` once CI is
  green on it; don't push to `main` directly.
- Don't commit secrets, `.env` files, `node_modules`, `dist`, datasets, uploaded photos or Playwright output.

## Reporting a wrong prediction

Use the "Wrong model prediction" issue template, or correct the result in the app and export your labels from **Data and
models**. The training pipeline can read that file (see "Retraining with your corrections" in the README).
