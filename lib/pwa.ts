// Install and update state for the offline app. The service worker is registered in production only, so dev always
// serves fresh files. A new version waits until the owner presses Update (components/Offline.tsx, UpdatePrompt).
import { useSyncExternalStore } from 'react';

interface InstallPrompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const state = { waiting: null as ServiceWorker | null, install: null as InstallPrompt | null, rev: 0 };
const listeners = new Set<() => void>();
const emit = () => { state.rev++; listeners.forEach(l => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Re-renders when an update is waiting or the browser offers to install. */
export function usePwa() {
  useSyncExternalStore(subscribe, () => state.rev);
  return { updateReady: !!state.waiting, canInstall: !!state.install };
}

export const applyUpdate = () => state.waiting?.postMessage('update');

export async function install() {
  const p = state.install;
  if (!p) return;
  await p.prompt();
  await p.userChoice;
  state.install = null; emit();
}

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches;

export function startPwa() {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); state.install = e as InstallPrompt; emit(); });
  window.addEventListener('appinstalled', () => { state.install = null; emit(); });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // The first install also takes control (clients.claim); only reload when the owner chose to update.
  let updating = false;
  sw.addEventListener('controllerchange', () => { if (state.waiting && !updating) { updating = true; location.reload(); } });
  window.addEventListener('load', async () => {
    const reg = await sw.register(`${import.meta.env.BASE_URL}sw.js`).catch(e => { console.warn('Service worker not registered', e); return undefined; });
    if (!reg) return;
    const offer = (w: ServiceWorker | null) => { if (w && sw.controller) { state.waiting = w; emit(); } };
    offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
    });
    // Look for a new version whenever the app comes back to the front.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  });
}
