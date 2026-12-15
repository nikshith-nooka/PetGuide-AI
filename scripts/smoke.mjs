// Smoke test of the built app in headless Chrome. Serves dist/ with `vite preview` under BASE_PATH (default /), waits
// for the offline cache, checks the intro video plays, continues as a guest, adds a pet with a breed found from a photo
// (the on-device image model, so WebAssembly compiles under the CSP), opens a deep link and runs a symptom check, then
// goes offline: a deep link reloads from the service worker and the intro video plays from the cache.
// Fails on any console error, uncaught exception, failed or 4xx/5xx load, or Content-Security-Policy violation.
// No extra dependency: it drives Chrome over the DevTools protocol with Node's built-in WebSocket (Node 22+).
// Usage: npm run build && npm run smoke              CHROME_PATH=/path/to/chrome picks the browser
//        BASE_PATH=/PetGuide-AI/ npm run build && BASE_PATH=/PetGuide-AI/ npm run smoke
//        SMOKE_URL=http://localhost:8080/ npm run smoke  checks a server that is already running (the container)
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const base = `/${(process.env.BASE_PATH ?? '/').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
const port = Number(process.env.SMOKE_PORT || 4631);
const url = process.env.SMOKE_URL || `http://localhost:${port}${base}`;
const photo = resolve('public/media/collage-dog.jpg');
const problems = [];
const children = [];
const profile = mkdtempSync(join(tmpdir(), 'petguide-smoke-'));

function cleanup() {
  for (const c of children) c.kill('SIGTERM');
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome still closing; it is a temp dir */ }
}
const fail = msg => { console.error(`Smoke test failed: ${msg}`); if (problems.length) console.error(problems.join('\n')); cleanup(); process.exit(1); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (existsSync(mac)) return mac;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try { return execFileSync('which', [name]).toString().trim(); } catch { /* try the next one */ }
  }
  fail('no Chrome found; set CHROME_PATH');
}

// 1. Serve the build.
// vite directly (not npx), so stopping this process stops the server.
if (!process.env.SMOKE_URL) children.push(spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'], { env: process.env, stdio: 'ignore' }));
for (let i = 0; ; i++) {
  try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ }
  if (i > 60) fail(`nothing answered at ${url}`);
  await sleep(500);
}

// 2. Start Chrome and connect. CI runners (Ubuntu 24.04) block Chrome's sandbox, so it is off there only.
const chrome = spawn(findChrome(), [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
  '--autoplay-policy=no-user-gesture-required', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
children.push(chrome);
const wsUrl = await new Promise((res, rej) => {
  let err = '';
  chrome.stderr.on('data', d => { err += d; const m = err.match(/DevTools listening on (ws:\S+)/); if (m) res(m[1]); });
  chrome.on('exit', code => rej(new Error(`Chrome exited (${code}): ${err}`)));
}).catch(e => fail(e.message));

const ws = new WebSocket(wsUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let nextId = 0, session;
const pending = new Map();
ws.addEventListener('message', ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id) {
    const p = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
    return;
  }
  const { method, params } = msg;
  if (method === 'Runtime.exceptionThrown') problems.push(`exception: ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`);
  if (method === 'Runtime.consoleAPICalled' && params.type === 'error') problems.push(`console.error: ${params.args.map(a => a.value ?? a.description).join(' ')}`);
  if (method === 'Log.entryAdded' && params.entry.level === 'error') problems.push(`${params.entry.source}: ${params.entry.text} ${params.entry.url ?? ''}`);
  if (method === 'Network.responseReceived' && params.response.status >= 400) problems.push(`HTTP ${params.response.status}: ${params.response.url}`);
  if (method === 'Network.loadingFailed' && !params.canceled) problems.push(`failed load: ${params.errorText} (${params.type})`);
});
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++nextId;
  pending.set(id, { res, rej });
  ws.send(JSON.stringify({ id, method, params, ...(session && { sessionId: session }) }));
});

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
({ sessionId: session } = await send('Target.attachToTarget', { targetId, flatten: true }));
await Promise.all(['Runtime.enable', 'Log.enable', 'Page.enable', 'Network.enable', 'DOM.enable'].map(m => send(m)));
// CSP violations also show up as Log errors; this listener records the directive too.
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: "addEventListener('securitypolicyviolation', e => console.error('CSP violation:', e.violatedDirective, e.blockedURI));",
});

/** Runs `fn` (source of an async function) in the page and returns its result. */
async function run(fn, timeout = 120_000) {
  const r = await send('Runtime.evaluate', { expression: `(${fn})()`, awaitPromise: true, returnByValue: true, timeout });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
// In-page helpers: wait for something, type into a React-controlled field, click a button by its text or label.
const helpers = `
  const until = async (f, ms = 60000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('Timed out: ' + f); await new Promise(r => setTimeout(r, 200)); } };
  const type = (el, v) => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const button = text => [...document.querySelectorAll('button')].find(b => (b.textContent.trim() === text || b.getAttribute('aria-label') === text) && !b.disabled);
  const heading = text => [...document.querySelectorAll('h1')].some(h => h.textContent.includes(text));
  const playing = async () => { const v = await until(() => document.querySelector('video')); const t = v.currentTime; await new Promise(r => setTimeout(r, 1200)); return v.currentTime > t && v.readyState >= 2 ? v.currentSrc : ''; };
`;
const step = async (name, body) => {
  try { const v = await run(`async () => { ${helpers} ${body} }`); console.log(`ok  ${name}${v ? `: ${v}` : ''}`); } catch (e) {
    const page = await run(`async () => location.pathname + ' | ' + document.body.innerText.replace(/\\s+/g, ' ').slice(0, 300)`).catch(() => '');
    fail(`${name}: ${e.message}\n  page: ${page}`);
  }
};
const navigate = async to => { await send('Page.navigate', { url: to }); await sleep(1500); };

// 3. First visit: the intro plays and the service worker installs the whole offline cache.
await navigate(url);
await step('intro video plays', `
  const src = await until(playing, 30000);
  if (!src.endsWith('${base}media/welcome.mp4')) throw new Error('video from ' + src);
  return src;`);
await step('offline cache complete', `
  const sw = await (await fetch('sw.js')).text();
  const want = JSON.parse(sw.match(/self.__PRECACHE = (\\[.*?\\]);/)[1]).length;
  for (const t = Date.now(); ; ) {
    const reg = await navigator.serviceWorker.getRegistration();
    const names = (await caches.keys()).filter(n => n.startsWith('petguide-shell-'));
    const have = names.length ? (await (await caches.open(names[0])).keys()).length : 0;
    if (have >= want && reg?.active) return have + ' files, scope ' + reg.scope;
    if (Date.now() - t > 110000) throw new Error('cached ' + have + ' of ' + want);
    await new Promise(r => setTimeout(r, 500));
  }`);
await step('continue as a guest', `
  (await until(() => button('Get Started'))).click();
  (await until(() => button('Continue without an account'))).click();
  type(await until(() => document.querySelector('input[name=pet-name]')), 'Smoke');
  (await until(() => button('Continue'))).click();
  (await until(() => button('Not sure? Find it from a photo') || [...document.querySelectorAll('button')].find(b => b.textContent.includes('Find it from a photo')))).click();
  await until(() => document.querySelector('#pet-analyzer-upload'));`);
// The photo goes in through the DevTools protocol, like a user picking a file.
const { root } = await send('DOM.getDocument', { depth: -1 });
const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#pet-analyzer-upload' });
await send('DOM.setFileInputFiles', { nodeId, files: [photo] });
await step('breed from a photo (on-device image model)', `
  (await until(() => button('Find the breed'))).click();
  const pick = await until(() => [...document.querySelectorAll('button')].find(b => !b.disabled && !b.textContent.includes('Downloading') && /\\d+%$/.test(b.textContent.trim())), 110000);
  const label = pick.textContent.trim();
  pick.click();
  return label;`);
await step('add the pet', `
  (await until(() => button('Continue'))).click();
  for (let i = 0; i < 3; i++) { (await until(() => button('Skip for now'))).click(); await new Promise(r => setTimeout(r, 300)); }
  (await until(() => button('Save Smoke'))).click();
  await until(() => location.pathname === '${base}dashboard' && heading('Smoke'));
  return location.pathname;`);
await navigate(`${url}symptom-checker`);
await step('deep link and a symptom check', `
  const box = await until(() => document.querySelector('[aria-label="Describe the symptoms"]'));
  type(box, 'vomiting since this morning and very tired');
  (await until(() => button('Send'))).click();
  await until(() => button('Past checks (1)'), 30000);
  return location.pathname;`);

// 4. Offline: the shell, the intro media and the pages come from the service worker under the base path. Emulating
// offline covers the page but not the service worker's own fetches, so the preview server is stopped too: nothing
// can come from the network. (With SMOKE_URL the server isn't ours to stop; only the emulation applies.)
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
if (!process.env.SMOKE_URL) {
  children[0].kill('SIGTERM');
  for (let i = 0; ; i++) {
    try { await fetch(url); } catch { break; }
    if (i > 20) fail('the preview server did not stop');
    await sleep(250);
  }
}
await navigate(`${url}health-log`);
await step('offline deep link reload', `
  await until(() => heading('Health records'), 30000);
  return location.pathname;`);
await run(`async () => localStorage.removeItem('petguide.session')`);
await navigate(url);
await step('intro video plays offline', `return await until(playing, 30000);`);

const csp = await run(`async () => document.querySelector('meta[http-equiv=Content-Security-Policy]')?.content ?? ''`);
if (!csp.includes("default-src 'self'")) problems.push('the built page has no Content-Security-Policy meta tag');

cleanup();
if (problems.length) {
  console.error(`Smoke test found ${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`Smoke test passed at ${url}: no console errors, exceptions, failed loads or CSP violations.`);
process.exit(0);
