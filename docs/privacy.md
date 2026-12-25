# Privacy and security

What is stored, what leaves the device and how the live site is locked down. The threat model is in [security.md](security.md). [Back to the README](../README.md)

## Privacy

Nothing leaves your device unless you choose to send it. Profiles, photos, records and reminders are stored only in
this browser; there is no server and no account in the cloud. You decide when something leaves: downloading a backup,
saving or sharing a poster, or opening a map link (which sends your search to Google Maps or OpenStreetMap). The data is
not encrypted, so anyone who can open this browser's storage can read it. Details are in [Privacy](#privacy-details)
and the [threat model](security.md).

## Security

The live site sends a Content Security Policy (in the page, plus `frame-ancestors 'none'` as a header), HSTS,
`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, a `Permissions-Policy` that allows only the camera
and location for this site, and cross-origin isolation headers (`cloudflare/prepare.mjs`). There is no server API and no
account. Report a vulnerability privately as described in [SECURITY.md](../SECURITY.md); the threat model is in
[docs/security.md](security.md).

## Privacy details

Everything stays in your browser: profiles, photos, records, labels. Nothing is uploaded. It is stored without encryption, so anyone with access to this browser's storage can read it, and a backup file can be read by anyone who has it. **Download backup** on *Your data* saves a copy, and **Delete all my data** wipes the pets, records, photos and settings (and, if you tick the box, the photo checks saved for offline use). Pet photos you add are stored as small images in the same local database. The vet finder's map links open Google Maps or OpenStreetMap in a new tab, which sends your search (or location, if you choose "near me") to that site.
