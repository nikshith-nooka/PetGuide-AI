# Changelog

All notable changes to PetGuide AI are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Versions are milestone names; the repository has no release tags yet. Dates are the commit dates.

## [Unreleased]

### Removed

- Local accounts, the sign-in screen and stored password hashes. PetGuide is guest-only: one database per browser,
  as many pets as you like. Old account data is moved into it on the next visit, then deleted with the hashes.

### Added

- *Your data* (`/your-data`): what's stored, backup, restore and delete everything.
- Real 404 status for unknown addresses, a sitemap, and deploys tagged with their commit.
- Ledger theme with an orange accent, IBM Plex type, colour-contrast checks in both modes, and an icon on every error.
- A label saying the symptom problem-area model was trained on synthetic text.
- A reload message when a screen fails to load, instead of a blank page.
- Every symptom result that isn't an emergency lists the signs that mean "go to a vet now".
- A step-by-step diagram of a photo check, and the architecture diagram redrawn for Cloudflare.

### Fixed

- Emergencies worded in ways the warning-sign rules missed, such as "stopped breathing", "bleeding and it won't stop",
  "won't wake up" and "ate a slug pellet", are now treated as emergencies.
- "Home care should be enough for now" now reads "Home care may be enough for now".
- Skin scanner: a label saved for one photo no longer shows for the next photo.
- Cloudflare: a missing file gets a 404. It used to get the app's page, cached for a year under `/assets/`.
- Contrast of the counts in the pet library.

### Removed

- The unused Gemini key example and the old AI Studio metadata.

## [3.0.0] - 2026-12-15

End-to-end tests, documentation and release readiness.

### Added

- Playwright end-to-end tests (`npm run e2e`, `e2e/`) against the production build served by `vite preview`, so the
  Content Security Policy and the service worker are the real ones. Every journey runs on desktop and on a Pixel 7
  profile, and fails on any console error, page error or CSP violation. The journeys: the intro, accounts and the
  wrong-password wait, onboarding, health records and weights, the care plan and snoozes, the symptom checker, the vet
  assistant, the breed explorer, the lost-pet poster, the breed photo check, backup and restore, and offline use with
  the server stopped.
- An `e2e` CI job with a cached Chromium; the Playwright report is uploaded only when a test fails.
- `CHANGELOG.md`, and screenshots of the app in `docs/screenshots/` (desktop and phone, light and dark).

### Changed

- README: a plainer product description, a "Measured, not claimed" table, licences and credits, and a screenshot gallery.
- `SECURITY.md`: supported versions, scope and private vulnerability reporting. `CONTRIBUTING.md`: setup, every test
  command, commit rules and the frozen intro.
- The architecture diagram is regenerated for local accounts, the care plan and the offline cache.

### Fixed

- Each dialog gets its own title id. Screens with two dialogs (the breed explorer) left one of them without a name for
  screen readers.

### Removed

- Three unused icon components.

## [2.6.0] - 2026-12-15

DevOps.

### Added

- Builds for a sub-path with `BASE_PATH` (for example GitHub Pages); routes, the service worker, the manifest and the
  photos all follow it.
- A size budget (`npm run check:size`) and a headless Chrome smoke test of the built app (`npm run smoke`).
- CI split into lint, test, eval, build and smoke jobs; the eval job fails below 100% red-flag recall.
- Weekly grouped Dependabot updates for npm and GitHub Actions, against `dev`.
- An optional nginx container (`Dockerfile`, `nginx.conf`) and a deploy guide (`docs/deploy.md`). Nothing is deployed
  automatically.

### Fixed

- Data written by older versions could be refused: long notes and list items are accepted again, and an unknown stored
  field no longer blocks an edit or a backup. Fixtures from the released version and V2.4 are tested.

## [2.5.0] - 2026-12-15

Security.

### Added

- A threat model (`docs/security.md`).
- Constant-time password hash comparison and a wait after 3 wrong passwords (5 seconds, doubling up to 15 minutes).
- Strict backup restore: size caps, no unknown fields or record kinds, type and length checks, then the checksum, every
  row and every pet reference, written in one transaction or not at all.
- Checks against script injection in names, notes and restored records; photos are checked and shrunk on the device
  before any model sees them.
- "Delete all my data" can also remove the saved photo-check models.
- PNG app icons, drawn by a dependency-free generator.
- A triage rule that treats a torn or broken nail as a vet visit.

### Changed

- GitHub Actions `checkout` and `setup-node` moved to v7.

## [2.4.0] - 2026-12-15

Offline.

### Added

- A hardened service worker that precaches the app shell, serves ranged media offline and updates when the owner
  chooses ("A new version of PetGuide is ready").
- Photo-check models are saved for offline use on first use or from Settings, with progress, size and removal.
- An install card on home and in Settings.
- A Content Security Policy meta tag in the production build.
- A Lighthouse audit of the built app (scores of 100 were reported for the milestone; no report file is kept in the
  repository).

## [2.3.0] - 2026-12-15

Discovery.

### Added

- The breed explorer: 58 dog and cat breeds with filters, sourced facts, compare up to 3 and breeds like yours.
- Care guides by topic and species, linked to the care plan and the vet assistant.
- The lost-pet poster lets the owner choose which contact details go on it, and save or share it as an image.

### Fixed

- Negated warning signs ("not vomiting") are understood without missing real emergencies ("not breathing").
- Adult deworming repeats every 3 months instead of once.
- The morning snooze says "Today 9:00" between midnight and 9:00.
- The phone tab bar highlights the right tab on every screen.

## [2.2.0] - 2026-12-15

The symptom checker and vet assistant, measured and improved (`npm run eval`).

### Changed

- Triage warning-sign rules: red-flag recall on 92 emergency descriptions went from 47.8% to 100%, and urgency accuracy
  on 159 descriptions from 59.1% to 89.3%.
- Vet assistant: everyday-word synonyms and species-aware ranking. Answers that show a right note went from 86.4% to
  95.5% (top-1 from 89.8% to 95.5%) on 88 questions.
- The first download went from 629 kB to 478 kB.

## [2.1.0] - 2026-12-15

Personalisation.

### Added

- A care plan for each pet, where every item says why and quotes the care note or breed note it comes from.
- Care-plan choices are stored per pet in the `carePrefs` table (database schema version 2); version 1 backups still
  restore.
- Notifications grouped into overdue, today and coming up, with snooze.
- A gentle flag when a pet's weight changes fast (more than 10% in 30 days, or more than 2% a week over two weeks).

### Changed

- Weights are shown in one consistent format.

## [2.0.0] - 2026-12-15

Stage 1: audit, stabilise and CI (V1.0), then the redesign and onboarding (V2.0).

### Added

- Local accounts with PBKDF2 password hashing, each with its own database; guest mode keeps working.
- Onboarding: a short, skippable sequence after the pet's name. Life stage, activity and care needs personalise
  nutrition defaults, care tips and triage.
- The symptom checker takes the pet's life stage into account.
- The plum and apricot redesign with light and dark themes.
- The intro guard: SHA-256 hashes in `scripts/check.ts` keep the welcome screen unchanged.
- CI concurrency, a timeout and the dependency audit.

### Fixed

- Type checking in CI: the React type packages were missing.
- The alerts loop could stall while working out the next due date.
- "Delete all my data" no longer logs the owner out or resets the theme.

## [1.0.0] - 2026-12-04

The offline rebuild: Gemini was replaced by models that run on the device.

### Added

- On-device breed and skin photo checks (onnxruntime-web), symptom triage in plain TypeScript with emergency
  warning-sign rules, and a vet assistant that searches built-in care notes.
- An IndexedDB database (Dexie) with validated, audited writes, health records, reminders and alerts.
- A service worker for offline use, the Python training and evaluation pipeline in `ml/`, and CI with a type check,
  unit checks and a build.

### Removed

- The Gemini API and its key.

## [0.1.0] - 2026-10-14

### Added

- The first version: a Google AI Studio app that used the Gemini API.
