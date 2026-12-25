# Development guide

Commands, CI, deploying, offline behaviour, the Content Security Policy, data integrity and the design system. [Back to the README](../README.md)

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

## Deploying

The build is a static site: `npm run build` writes `dist/`, and any static host works if unknown paths fall back to
`index.html`. The live site is a Cloudflare Workers static site: `npm run deploy` builds it, prepares `.cloudflare/` and publishes it
with Wrangler (needs the owner's Cloudflare login; see [cloudflare/README.md](../cloudflare/README.md)). `cloudflare/worker.js` joins
the two model files that are over Cloudflare's 25 MiB limit and answers missing files and unknown addresses with a 404 (an
unknown address gets the app's "not found" page). Each release is tagged with the commit it was built from
(`npx wrangler@4 deployments list --name nikshith-petguide`).
[docs/deploy.md](deploy.md) covers GitHub Pages under a sub-path (`BASE_PATH=/PetGuide-AI/`), what Pages can't do,
rollback, and an optional nginx container. Nothing is deployed automatically.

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

The full threat model (what is stored where, what leaves the device, attackers and mitigations) is in [docs/security.md](security.md).

## Data integrity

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

## Design

- Ledger, the design shared by these portfolio apps: neutral greys with one orange accent (`#B4520E`, `#F08942` in dark mode). Light and dark themes (Settings, or match the device).
- Every text and fill pair the screens use is checked against WCAG AA (4.5:1) in both modes by `npm test`. Errors always show an icon with the words, never colour alone.
- Type: IBM Plex Sans, with Plex Mono for figures, bundled with the app.
- Phones get a bottom tab bar (Home, Records, Health, Care, More); wider screens get a sidebar.
- Every screen has loading, empty and error states. Buttons and links have visible focus, and motion respects reduced-motion settings.
- Tokens are written as CSS variables by `tailwind.config.js` (light, dark, and `.theme-light` for the printed poster and toasts).

**The intro is frozen.** The welcome video screen (`components/Welcome.tsx`, `components/icons/PawPrintIcon.tsx`, `public/media/welcome.mp4`, `public/media/welcome-poster.jpg`, the `intro:start`/`intro:end` block in `index.css` and the `fade-in` animation in `tailwind.config.js`) is guarded by SHA-256 hashes in `scripts/check.ts`. Changing any of it fails the tests.
