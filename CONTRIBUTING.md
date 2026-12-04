# Contributing to PetGuide AI

Thanks for helping. Bug reports, fixes, better care content and model improvements are all welcome.

## Setting up

```bash
npm ci
npm run dev        # http://localhost:3000
```

Node.js 22.18 or newer is needed; `npm run check` runs TypeScript files directly with Node's type stripping.

Before opening a pull request, run the same steps CI runs:

```bash
npx tsc --noEmit
npm run check
npm run build
```

## How the code is organised

- `App.tsx`: routes (History API), database start-up and the alert loop.
- `components/`: one file per screen. Shared pieces live in `ui.tsx` (fields, buttons, modal, toasts), `Shell.tsx` (navigation, bell, pet switcher) and `RecordSection.tsx` (list + add/edit sheet + undoable delete).
- `lib/db.ts` and `lib/schema.ts`: the database. Every write goes through `create` / `update` / `remove`, which validate, timestamp and audit in one transaction.
- `lib/alerts.ts`: alert rules as pure functions. Pass `now` in; don't read the clock inside a rule.
- `ml/`: Python training and evaluation. See the reports in `ml/reports/`.

## Ground rules

- **Changing the database schema:** add `this.version(N + 1).stores({...}).upgrade(...)` in `lib/db.ts`, bump `SCHEMA_VERSION`, and add a test in `scripts/check.ts`. Never edit an existing version.
- **New record fields:** add the type and its validation rule in `lib/schema.ts`. Forms show the rule's message inline, so write it for the user ("Weight must be more than 0 and under 200 kg").
- **Logic gets a check:** anything with a branch (alert rules, calculations, parsing) needs an assertion in `scripts/check.ts`. Use fixed dates, not `new Date()`.
- **Accessibility:** controls need a visible label or `aria-label`, touch targets at least 44 px, text contrast 4.5:1. Motion must respect `prefers-reduced-motion` (the global rule in `index.css` handles CSS animations; use `useCountUp` / `Modal` for JS-driven motion).
- **Medical wording:** PetGuide gives information, not diagnoses. Don't overstate model accuracy. Emergency guidance should always point to a vet.
- **No tracking, no network calls** beyond what's already there (map links in the vet finder). Data stays on the device.
- **Commits:** small and focused, with a message that says what changed and why.

## Reporting a wrong prediction

Use the "Wrong model prediction" issue template, or correct the result in the app and export your labels from **Data & Model**. The training scripts can read that file (`python ml/preprocess.py --feedback petguide-feedback.json`).
