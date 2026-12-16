# Deploying PetGuide

PetGuide is a static site: `npm run build` writes everything to `dist/`, and any host that serves files can run it.
The live site, https://petguide.nikshith.cv, runs on Cloudflare: see [cloudflare/README.md](../cloudflare/README.md).
This page covers GitHub Pages at `https://nikshith-nooka.github.io/PetGuide-AI/` (not set up) and the optional
container. Nothing here is automated: the repository has **no deploy workflow and no secrets**. Steps marked **[You]** need the
repository owner.

## What gets served

Measured on the `BASE_PATH=/PetGuide-AI/` build (`npm run check:size` prints this table; CI writes it to the job summary).

| What | Size | When it is downloaded |
|---|---|---|
| First visit: the app shell (57 files: HTML, scripts, styles, fonts, icons, the intro video and poster, the model descriptions, the symptom model) plus `sw.js` | 11.0 MiB | On the first visit, so every screen works offline afterwards |
| Breed recognition (`models/breeds.onnx`) | 22.2 MiB (23.3 MB) | Only if the owner uses it or saves it in Settings |
| Skin check (`models/skin.onnx`) | 53.8 MiB (56.4 MB) | The same |
| High accuracy breeds (`models/breeds_hq.onnx`, optional) | 54.0 MiB (56.6 MB) | The same |
| Image engine (`assets/ort-wasm-simd-threaded-*.wasm`), shared by the three above | 14.2 MiB | With the first photo check saved |
| Whole site (`dist/`, 66 files) | 155.7 MiB | Never all at once |

The largest file is 56.6 MB, under GitHub's 100 MB per-file limit, and the site is well under the 1 GB Pages limit.
The models are committed in `public/models/` (plain git, not LFS), so a fresh clone builds with no download, and
there is nothing to pin with checksums. `npm run check:size` fails the build if the first visit passes 12 MiB, any
file passes 60 MiB or the site passes 200 MiB.

## The base path

The site lives at `/PetGuide-AI/` on Pages and at `/` everywhere else. One build variable decides which:

```bash
BASE_PATH=/PetGuide-AI/ npm run build     # GitHub Pages
npm run build                             # root of a domain (the default, BASE_PATH=/)
```

It sets Vite's `base`, so scripts, styles, icons, the manifest link, the model and engine downloads and the service
worker (its registration, its scope and its precache list) all sit under it. The router reads and writes paths under
it (`lib/routes.ts`), and the manifest uses relative URLs. The intro screen (`components/Welcome.tsx`) is frozen and
names its video and poster from the root, so the build rewrites those two URLs in the compiled code
(`introUnderBase` in `vite.config.ts`); the source file and its guard hash don't change. The Content Security Policy
needs no change: `'self'` is the origin, whatever the path.

CI builds with `BASE_PATH=/PetGuide-AI/` on every push, uploads `dist/` as an artifact, and runs `npm run smoke`
against it: headless Chrome plays the intro, adds a pet with a breed found from a photo, runs a symptom check, then
stops the server and reloads a deep link and the intro from the service worker. It fails on any console error,
failed load or CSP violation. To check by hand:

```bash
BASE_PATH=/PetGuide-AI/ npm run build
BASE_PATH=/PetGuide-AI/ npm run smoke                  # or: BASE_PATH=/PetGuide-AI/ npm run preview
```

## GitHub Pages, step by step

1. **[You]** Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. **[You]** Settings → Environments → `github-pages` (created by step 1) → Deployment branches and tags: add
   **`dev`**. By default only the default branch (`main`) may deploy; this lets the workflow below run from `dev`.
3. **[You]** Add the workflow below as `.github/workflows/pages.yml` on `dev`. It runs only when started by hand
   (Actions → Pages → Run workflow → branch `dev`), builds with `BASE_PATH=/PetGuide-AI/`, runs the tests and the size
   budget first, and needs no secrets: `id-token: write` lets `deploy-pages` prove which workflow it is.

   ```yaml
   name: Pages

   on:
     workflow_dispatch:

   permissions:
     contents: read
     pages: write
     id-token: write

   concurrency:
     group: pages
     cancel-in-progress: false

   jobs:
     build:
       runs-on: ubuntu-latest
       timeout-minutes: 15
       env:
         BASE_PATH: /PetGuide-AI/
       steps:
         - uses: actions/checkout@v7
           with:
             persist-credentials: false
         - uses: actions/setup-node@v7
           with:
             node-version: 24
             cache: npm
         - run: npm ci
         - run: npm test
         - run: npm run build
         - run: npm run check:size
         - uses: actions/configure-pages@v6
         - uses: actions/upload-pages-artifact@v5
           with:
             path: dist

     deploy:
       needs: build
       runs-on: ubuntu-latest
       environment:
         name: github-pages
         url: ${{ steps.deployment.outputs.page_url }}
       steps:
         - id: deployment
           uses: actions/deploy-pages@v5
   ```

4. **[You]** Run it once. Then open `https://nikshith-nooka.github.io/PetGuide-AI/`: the intro plays, *Continue
   without an account* opens onboarding, and after one visit the app opens with the network off (DevTools → Network →
   Offline, then reload). Settings → Offline and storage should list the three photo models with their sizes.

## What Pages can't do

- **No response headers of your own.** So:
  - no `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy`: the image models run on one thread, so photo
    checks are slower than under `vite preview` or the container;
  - no `frame-ancestors`: another site could frame the app (the CSP meta tag can't carry it);
  - no `X-Content-Type-Options` or `Referrer-Policy` of PetGuide's choosing.
- **No rewrites.** Pages answers an unknown path with `404.html`, which the build makes as a copy of `index.html`.
  A deep link such as `/PetGuide-AI/health-log` opened before the service worker is installed works, but with HTTP
  status 404 (browsers show the page; link checkers report a 404). After the first visit the service worker answers
  every page itself.
- **Fixed caching.** Pages sends `Cache-Control: max-age=600` for every file, so a new version can take up to
  10 minutes to be noticed; the app then shows "A new version of PetGuide is ready".
- **Limits.** 1 GB per site, 100 MB per file (git), a soft 100 GB of traffic a month. A visitor who saves all three
  photo models downloads about 160 MB.
- No server: nothing can send notifications while the app is closed, and there are no accounts across devices
  (both are true on any host; see the README).

## Rolling back

- **Fastest:** Actions → Pages → the last good run → **Re-run all jobs**. A re-run deploys the commit that run built.
- **Or** revert the bad commit on `dev` (`git revert <sha>`, push) and run the workflow again.
- **Take the site down:** Settings → Pages → **Unpublish site**.
- Visitors who already have the bad version get the rollback like any update: the service worker notices the new
  `sw.js` and the page offers *Update*. Their pets and records are in their browser and aren't touched by a deploy.

## The container (optional)

For hosting at the root of your own domain. nginx runs as a non-root user (uid 101) on port 8080, from the nginx
team's image on ghcr.io pinned by digest, with an `apk upgrade` layer for Alpine fixes released after the pin. It
serves `wasm`, `onnx`, `mjs`, `webmanifest` and `mp4` with the right types, answers byte-range requests (the intro
video), sends `frame-ancestors 'none'`, `nosniff`, `no-referrer` and cross-origin isolation, sends unknown page paths
to `index.html` and missing files to a 404, and has a health check.

```bash
docker build -t petguide .
docker run --rm -p 8080:8080 petguide                     # http://localhost:8080/
SMOKE_URL=http://localhost:8080/ npm run smoke            # the same smoke test, against the container
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
  aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36 image petguide
```

Measured on 15 December 2026: the image is 147 MB (the photo models are about 136 MB of it); the smoke test passed against it;
Trivy 0.77.0 found 0 vulnerabilities of any severity (Alpine 3.24.4) and no Dockerfile misconfigurations.
