# Security Policy

## Supported versions

Only the latest commit on the default branch is supported.

## Reporting a vulnerability

Please **don't open a public issue**. Report it privately through GitHub:
[Report a vulnerability](https://github.com/nikshith-nooka/PetGuide-AI/security/advisories/new).

Include what you found, how to reproduce it, and what an attacker could do with it. You should get a reply within a week.

## What's in scope

PetGuide runs entirely in the browser and has no backend. Accounts are local to the browser and the data is not encrypted; the threat model is in [docs/security.md](docs/security.md). The most relevant areas are:

- the backup import (`parseBackup` and `importBackup` in `lib/db.ts`), which parses user-supplied JSON
- local accounts (`lib/accounts.ts`): password hashing, the wrong-password wait, separation between accounts
- anything that could run script from stored data (pet names, notes, imported records)
- the service worker (`public/sw.js`) and what it caches
- dependencies, including `onnxruntime-web`

Model accuracy problems aren't security issues; use the "Wrong model prediction" issue template for those.
