# Image models and app loading: measured in the browser

All numbers below were measured on 15 Dec 2026 on a desktop Apple silicon Mac in Chrome, before (commit 61c6529)
and after this round of changes, with the same steps each time. Phones will be slower.

## Image model accuracy

The labelled image test sets are not in the repository (`ml/data/` is git-ignored: the datasets are downloaded by
`ml/download_data.py`), so nothing was re-scored here. The shipped models are unchanged; their measured test
accuracy is in `breeds.md` and `skin.md`:

| model | test accuracy | top-3 | test images |
|---|---|---|---|
| `breeds.onnx` (default) | 94.6% | 99.4% | 3,669 |
| `skin.onnx` | 72.9% | 95.8% | 48 |

No model was retrained or swapped: there is no smaller skin model to compare against on the same test set, so a
change could not be measured honestly.

## Image model latency in Chrome

Method: a fresh browser profile (empty cache), the app's own `lib/imageModel.ts` on the dev server, one real photo
from `public/media/`. *Load* is downloading the `.onnx` from the local server and creating the session. *Warm* is the
median of 10 further runs. onnxruntime-web runs single-threaded here (the app is not cross-origin isolated).

| model | load | first photo | cold total (load + first) | warm median |
|---|---|---|---|---|
| breeds, before | 293 ms | 257 ms | 551 ms | 218 ms |
| skin, before | 192 ms | 943 ms | 1,135 ms | 956 ms |

The first run was at most about 30 ms slower than a warm run, so a dummy warm-up inference would not help and was not
added. The cost of a first scan is the model download and session start, which used to begin only after the owner
pressed the button.

**Change:** both scanners now start loading the model as soon as a photo is picked (`PetAnalyzer.tsx`,
`WoundScanner.tsx`), while the owner is still looking at the preview. The production service worker already keeps the
model files after the first download.

| model | time from pressing the button to the result, first photo, button pressed 1.5 s after picking | warm median |
|---|---|---|
| breeds, before | 551 ms | 218 ms |
| breeds, after | **241 ms** | 200 ms |
| skin, before | 1,135 ms | 956 ms |
| skin, after | **719 ms** | 808 ms |

Over a real network the download (23 MB for breeds, 56 MB for skin) is much longer than 1.5 s, so the head start
saves time but does not hide the whole first download. Warm runs vary by about 10% between sessions; the warm numbers
did not change by design.

## Main bundle

`npm run build`, the entry chunk:

| | size | gzip |
|---|---|---|
| before | 629.2 kB (over Vite's 500 kB warning) | 200.9 kB |
| after | **478.4 kB** | **152.7 kB** |

Every screen except home is now loaded on first visit (`App.tsx`), including sign-in. The entry chunk is React,
Dexie, the shell, home and the care plan.

## Dashboard: time until it is usable

Method: production build (`vite preview`), a fresh browser profile with the sample pet loaded, hard reload of
`/dashboard`, time from navigation start until the pet's ID tag is on screen (the app has loaded the database and
rendered home), two runs each. CPU slowed 4x in DevTools, with and without "Fast 4G" network throttling. Chrome
reported no long tasks in either version, so this render time is the time-to-interactive.

| | 4x CPU | 4x CPU + Fast 4G |
|---|---|---|
| before | 111-113 ms | 640-654 ms |
| after | **95-105 ms** | **586-594 ms** |

Most of the throttled time is downloading the entry chunk, which is why the 48 kB (gzip) cut shows up there.
