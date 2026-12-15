# Security Policy

## Supported versions

PetGuide is a static web app with no release tags yet. Fixes go to `dev` and then to `main`.

| Version | Supported |
|---|---|
| The latest commit on `main` | Yes |
| The latest commit on `dev` | Yes, as the next release |
| Anything older, forks and copies hosted by others | No |

If you host your own copy, rebuild it from the latest `main` to get fixes.

## Reporting a vulnerability

Please **don't open a public issue, discussion or pull request** for a security problem. Report it privately with
GitHub's private vulnerability reporting:
[Report a vulnerability](https://github.com/nikshith-nooka/PetGuide-AI/security/advisories/new)
(the repository's **Security** tab, then **Report a vulnerability**).

Include what you found, the steps to reproduce it, the browser and version, and what an attacker could do with it. You
should get a first reply within 7 days. Once a fix is ready, it is released and the advisory is published, with credit
if you want it.

## Scope

PetGuide runs entirely in the browser and has no backend. Accounts are local to the browser and the data is not
encrypted; the threat model is in [docs/security.md](docs/security.md).

In scope:

- the backup import (`parseBackup` and `importBackup` in `lib/db.ts`), which parses user-supplied JSON
- local accounts (`lib/accounts.ts`): password hashing, the wrong-password wait, separation between accounts
- anything that could run script from stored or imported data (pet names, notes, records, photos)
- the Content Security Policy (`vite.config.ts`) and the service worker (`public/sw.js`): what they allow and cache
- the optional container (`Dockerfile`, `nginx.conf`)
- dependencies, including `onnxruntime-web`

Out of scope:

- someone with access to the device or the browser profile reading the stored data; it is not encrypted, by design and
  as documented
- a backup file read by someone who has it; backups are plain JSON, as documented
- attacks that need a malicious browser extension or a compromised browser
- missing security headers on a host you run yourself (the container's `nginx.conf` sets them)
- wrong model predictions; use the "Wrong model prediction" issue template for those
