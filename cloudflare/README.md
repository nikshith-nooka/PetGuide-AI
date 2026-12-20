# Publishing to Cloudflare

The live site is https://petguide.nikshith.cv, a Cloudflare Workers static site named `nikshith-petguide`.

```bash
npm install
npx wrangler@4 login     # once per computer, opens the browser
npm run deploy
```

`deploy` builds the app, prepares `.cloudflare/` and publishes it. Pushing to GitHub does not publish anything.
To look before publishing, run `npm run build`, `node cloudflare/prepare.mjs`, then `npx wrangler@4 dev --config .cloudflare/wrangler.json`.

| File | What it does |
|---|---|
| `prepare.mjs` | Copies `dist/`, splits files Cloudflare would refuse (over 25 MiB), writes the security and cache headers and the Wrangler settings |
| `worker.js` | Joins the split files again when a browser asks for one; gives the app's page for its own addresses (the list `prepare.mjs` writes to `routes.json` from `lib/routes.ts`), and a 404 for a missing file or any other address. Everything else is served as a plain file |

**Domain:** the `petguide` DNS record must be set to **Proxied** in Cloudflare; the site is attached to `petguide.nikshith.cv/*`.

**Undo a bad release:** `npx wrangler@4 rollback --name nikshith-petguide`.
