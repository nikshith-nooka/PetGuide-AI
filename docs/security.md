# Security and privacy: threat model

PetGuide is a static web app. There is no PetGuide server, API or database outside the browser: the host only
serves the app's files. This page lists what the app keeps, where, what leaves the device, who might attack it,
and what stops them. Everything marked *tested* is checked by `npm test` (`scripts/check.ts`); the rest was
read in the code or checked in a browser, and says so.

**PetGuide does not encrypt anything it stores.** A password keeps people apart inside the app; it doesn't make
the data unreadable to someone who can open the browser's storage.

## Assets and where they live

| Asset | Where | Notes |
|---|---|---|
| Pet profiles and health records (weights, meals, medicines, vaccinations, vet visits, reminders, symptom checks, scans, care plan, saved vets, activity) | IndexedDB: `petguide` in guest mode, `petguide-<account id>` for each account | Plain records, not encrypted. Every write goes through `validate()` in `lib/schema.ts` |
| Photos | Same database: the pet's profile photo (`pets.photo`), skin-check photos (`skinScans.image`) and photos saved with a corrected label (`feedback.image`) | Shrunk on the device to a JPEG data URL (short side 256 to 400 px) before they are stored |
| Lost-pet poster, including the phone number or email you type | Memory only (the page's state) while the poster screen is open | Not written to the database. It leaves the page only when you print, save the image, copy the text or share it |
| Accounts | IndexedDB `petguide-accounts`: name, email, salt, password hash, iteration count, database name, wrong-password count and lock time | No password, in any form (*tested*: a walk through every database and both storages) |
| Who is signed in | localStorage `petguide.session`: an account id or `guest` | Also `petguide.theme` and `petguide.installDismissed` |
| A question handed to the vet assistant | sessionStorage `petguide.ask` | Removed as soon as the assistant reads it |
| App files | Cache Storage `petguide-shell-<version>` | Only this site's own static files (*tested*). No personal data |
| Image models and their engine | Cache Storage `petguide-models` | Downloaded on first use or from Settings. No personal data |
| Backups | A JSON file in your downloads | Contains everything above for the account, photos included, in plain text |

## What leaves the device

Nothing is uploaded, and the app makes no request that carries your data. Checked three ways:

- *Tested*: the only `fetch` calls in the app are GET or HEAD requests for the model files on this site, and no
  code uses `XMLHttpRequest`, `sendBeacon`, `WebSocket` or `EventSource`.
- The Content Security Policy below sets `connect-src 'self'`, so the browser refuses any request to another site.
- In a browser, the network log while adding a pet, a photo and running the photo checks showed only requests to
  the app's own origin, for its own files.

What can leave, only when you choose it:

- **Map links** on the vet screen open Google Maps or OpenStreetMap in a new tab. That sends the city or postcode
  you typed, or your coordinates if you pressed "Near me" (the browser asks for location permission first).
- **Call** links hand the vet's phone number to your phone app.
- **The poster**: printing, saving the image, copying the text or the Share button (your system's share sheet)
  pass the poster, with the contact details you chose to put on it, to wherever you send it.
- **Backups** are files you download and keep yourself.
- The host that serves the app sees ordinary requests for its files (address, browser, which file), like any website.

## Attackers and mitigations

### Someone else using the same device or browser

- Guest mode is shared by anyone using that browser, and the sign-in screen says so.
- Each account has its own database, so inside the app nobody sees another account's pets without its password.
- **What an account doesn't do:** the data is not encrypted. Someone with access to the browser (developer tools,
  or the profile folder on disk) can read every database without a password. The sign-in screen, Settings and the
  README say this.
- Passwords are hashed with PBKDF2-SHA-256, 210,000 iterations, a random 16-byte salt per account (*tested*: two
  accounts with the same password get different salts and hashes). The hash protects the password itself, which
  people often reuse elsewhere; it doesn't protect the pets' data, for the reason above.
- The stored hash is compared in constant time (`sameDigest`, *tested*). An unknown email costs the same hash work
  and gets the same message as a wrong password.
- After 3 wrong passwords in a row, each further try for that account must wait 5 seconds, doubling up to
  15 minutes; a correct password resets it (*tested*). The count is kept in the same browser, so it slows guessing
  through the sign-in screen only. Someone with developer tools could reset it, but could also read the data directly.
- **Delete all my data** (Settings) clears the account's database (every table, settings and the audit log), the
  PetGuide keys in localStorage and sessionStorage, and, if you tick the box, the saved image models (*tested*: a
  walk through every database and both storages afterwards finds no trace). It keeps who is signed in and the theme.
  The app-files cache is left, since it holds no personal data. **Delete account** removes the account and its
  whole database.
- A forgotten password can't be reset. Data can come back only from a backup.

### Script injection (XSS)

- Everything you type is shown as text: React escapes it, and no code uses `dangerouslySetInnerHTML`,
  `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` or `new Function` (*tested* across
  `lib/`, `components/`, `App.tsx` and `index.tsx`).
- Links built from what you type: `tel:` links keep only digits and `+`; map links are fixed `https://` addresses
  with the search encoded by `encodeURIComponent`. No link can start with typed text (*tested*).
- The lost-pet poster image is drawn on a canvas with `fillText`, so names like `<script>` are painted as letters
  (*tested*: the poster text keeps them literally, and rendering escapes them).
- A stored photo must be a `data:image/jpeg`, `png` or `webp` URL under 400,000 characters. SVG and `javascript:`
  values are refused (*tested*).
- The Content Security Policy blocks any script that isn't one of the app's own files or the one inline theme script.

### A malicious or damaged backup file

Restoring runs these checks, in this order, and writes nothing unless all of them pass (*tested* with 18 bad files,
including oversized ones, a `__proto__` key and script-tag names):

1. File size at most 50 MB, checked before the file is read; then it must parse as JSON.
2. Only the fields a backup has (`app`, `schemaVersion`, `exportedAt`, `checksum`, `data`), a known schema
   version, and only known record kinds.
3. At most 50,000 records. Every record may hold only the fields its kind has, each of the right type: text up to
   2,000 characters (most fields have tighter limits in step 5), except notes, a vet's address and a symptom
   description kept with a corrected label, which take up to 20,000 (older versions never limited them; see *Data from
   older versions* below); lists of up to 50 texts of up to 2,000 characters; photos as above.
4. The SHA-256 checksum must match. This catches damage and edits made by hand. It is not a signature: anyone can
   recompute it, so it does not prove who made the file.
5. Every record passes the same rules as a form in the app, and every record points at a pet that exists.
6. You see a preview (how many records are new and how many replace ones with the same id), then everything is
   written in one database transaction. A failure part-way leaves the database as it was.

Names such as `<script>alert(1)</script>` are valid names: they restore exactly as typed and are shown as text.
A restore adds and replaces records; it never deletes any.

### Data from older versions

The strict field list (V2.5) applies to every write, so it was checked against what earlier versions actually wrote:
the released `main` (3ac60de, database schema 1) and the last V2.4 commit before the strict list (a71ab9e, schema 2
with `carePrefs`, `activity`, `needs` and the every-3-months repeat). Their own `lib/db.ts` was run to produce a
database and a backup, kept as `scripts/fixtures/legacy.json`, and `npm test` opens, reads, edits, exports and
restores both (*tested*).

- **What was found:** every field any version wrote is in the current list; nothing was renamed or removed, and the
  schema 1 database upgrades to schema 2 on its own (Dexie adds the `carePrefs` table), so no migration is needed.
  But no version before V2.5 limited the length of pet notes, vet-visit notes, a vet's address or the symptom
  description saved with a corrected label. A pasted vet summary over 2,000 characters made V2.5 refuse to restore
  that backup, refuse every edit of that record, and refuse to restore a backup it had just made itself.
- **The fix:** those four fields take up to 20,000 characters, and list items up to 2,000. Everything else stays
  strict: unknown fields, `__proto__`, wrong types, oversized text, `javascript:` and SVG photos are refused in a
  backup made from that same legacy data (*tested*).
- **Unknown fields** in a stored record (no version wrote any; only a record changed by hand could have one) never
  block an edit: the edit leaves them out and the audit log names them, and backups leave them out too, so a backup
  the app makes can always be restored. The app never read them. A *backup file* with an unknown field is still
  refused, since no version writes one.
- Pre-database data in `localStorage` (development builds before the first release) is still copied once by
  `migrateFromLocalStorage`; its shapes (pet, history, feedback, saved vets) are all known fields.

### A malicious photo

The type (JPEG, PNG, WebP, GIF or BMP) and size (up to 25 MB) are checked before the photo is decoded. After
decoding, a photo wider or taller than 12,000 px, or over 50 megapixels, is refused (*tested*, with a stand-in
decoder). Decoding itself is done by the browser. Photos are only drawn on a canvas on this device.

### Dependencies and the app's own files

- `npm audit` reports 0 known vulnerabilities (all dependencies, December 2026), and CI fails on a high or
  critical one in the shipped dependencies.
- The service worker (`public/sw.js`) handles only GET requests to this site; requests to any other site go
  straight to the network, untouched and uncached. It never stores the model files itself (the page saves those
  to their own cache), and each new version deletes the caches of older versions while keeping the saved models
  (*tested* by running the worker against a stand-in cache).
- The app trusts the host to serve the files unmodified. Use a host with HTTPS.

## Content Security Policy

The production build adds this policy as a meta tag (`vite.config.ts`, `offlineBuild`):

```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'sha256-<theme script>'; style-src 'self';
img-src 'self' data: blob:; media-src 'self'; font-src 'self' data:; connect-src 'self';
worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'
```

- `wasm-unsafe-eval` lets the image models compile WebAssembly. JavaScript `eval` stays blocked; `unsafe-inline`
  and `unsafe-eval` are not used (*tested*).
- The one inline script sets the theme before the first paint; it is allowed by its hash, computed at build time.
- `data:` and `blob:` images are pet photos and the poster; `data:` fonts are small fonts the build inlines.
- A meta tag can't set `frame-ancestors`, so protection against being framed by another site depends on the host's
  headers. So does HSTS. The live site on Cloudflare sends `frame-ancestors 'none'`, HSTS, `nosniff`, `no-referrer` and
  cross-origin isolation (`cloudflare/prepare.mjs`). The optional container sends the same except HSTS; GitHub Pages
  can't send custom headers ([docs/deploy.md](deploy.md)).

## What is not covered

- Encryption at rest. Adding it properly would mean deriving a key from the password and encrypting every record
  and photo, and losing the data with a forgotten password. It isn't implemented, so nothing here claims it.
- Malware, browser extensions or anyone with control of the browser itself.
- Someone who gets hold of a backup file: it is readable by design, so keep it private.

Report a vulnerability as described in [SECURITY.md](../SECURITY.md).
