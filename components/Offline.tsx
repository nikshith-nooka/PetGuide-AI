// Offline pieces: the notice on the image checks, the Settings section that downloads and removes the image models,
// the install card and the update prompt.
import React, { useCallback, useEffect, useState } from 'react';
import { ENGINE_URL, downloadModel, isSaved, modelInfo, removeModel, savedBytes, type ImageTask } from '../lib/modelCache';
import { applyUpdate, install, isInstalled, usePwa } from '../lib/pwa';
import { Button, useToast } from './ui';

const TASKS: ImageTask[] = ['breeds', 'skin', 'breeds_hq'];
const LABEL: Record<ImageTask, { name: string; what: string }> = {
  breeds: { name: 'Breed recognition', what: 'Finds the breed from a photo.' },
  skin: { name: 'Skin check', what: 'A first look at a skin problem from a photo.' },
  breeds_hq: { name: 'High accuracy breed recognition', what: 'Optional, slower and a little more accurate.' },
};
export const mb = (b?: number) => (b ? `${Math.round(b / 1e6)} MB` : '');

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    addEventListener('online', on); addEventListener('offline', off);
    return () => { removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);
  return online;
}

/** On an image check: says plainly when a download is needed, how big it is, and how far along it is. */
export const ModelNotice: React.FC<{ task: ImageTask; progress?: number | null }> = ({ task, progress }) => {
  const online = useOnline();
  const [saved, setSaved] = useState<boolean>();
  const [size, setSize] = useState<{ model?: number; engine?: number }>({});
  useEffect(() => {
    let live = true;
    Promise.all([isSaved(task), modelInfo(task), savedBytes(ENGINE_URL)]).then(([s, info, engine]) => { if (live) { setSaved(s); setSize({ model: info.bytes, engine }); } });
    return () => { live = false; };
  }, [task, progress === 1]);
  if (saved !== false) return null;
  const sizes = size.model ? ` (${mb(size.model)}${size.engine ? '' : ', plus the image engine the first time'})` : '';
  if (!online) return (
    <p role="status" className="text-sm rounded-xl p-3 bg-amber-50 border border-amber-200 text-amber-900">
      <strong>Download needed.</strong> The {LABEL[task].name.toLowerCase()} hasn't been saved on this device yet{sizes}, and you're offline. Connect to the internet to use it once, or save it for offline use in Settings. Everything else in PetGuide works offline.
    </p>
  );
  return (
    <div className="text-xs text-slate-600 space-y-1.5" role="status">
      <p>The first check downloads the {LABEL[task].name.toLowerCase()}{sizes}. After that it's saved and works offline.</p>
      {progress != null && progress < 1 && (
        <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden" role="progressbar" aria-label="Download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <div className="h-full bg-brand-500 transition-[width] duration-200" style={{ width: `${progress * 100}%` }} />
        </div>
      )}
    </div>
  );
};

interface Row { task: ImageTask; size?: number; saved?: number }

/** Settings: save the image models for offline use, see how much space PetGuide uses, and remove them. */
export const OfflineSettings: React.FC = () => {
  const toast = useToast();
  const online = useOnline();
  const [rows, setRows] = useState<Row[]>([]);
  const [engine, setEngine] = useState<number>();
  const [usage, setUsage] = useState<{ used?: number; quota?: number }>({});
  const [busy, setBusy] = useState<{ task: ImageTask; progress: number } | null>(null);

  const refresh = useCallback(async () => {
    const all = await Promise.all(TASKS.map(async task => ({ task, info: await modelInfo(task), saved: await savedBytes(`${import.meta.env.BASE_URL}models/${task}.onnx`) })));
    setRows(all.filter(r => r.info.available || r.saved).map(r => ({ task: r.task, size: r.info.bytes ?? r.saved, saved: r.saved })));
    setEngine(await savedBytes(ENGINE_URL));
    const est = await navigator.storage?.estimate?.().catch(() => undefined);
    setUsage({ used: est?.usage, quota: est?.quota });
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const download = async (task: ImageTask) => {
    setBusy({ task, progress: 0 });
    try {
      await navigator.storage?.persist?.().catch(() => false); // ask the browser not to clear it when space runs low
      await downloadModel(task, progress => setBusy({ task, progress }));
      toast({ title: `${LABEL[task].name} saved`, detail: 'It now works offline.', tone: 'success' });
    } catch (e) {
      toast({ title: 'Download didn\'t finish', detail: online ? (e as Error).message : 'You\'re offline. Try again when you\'re connected.', tone: 'warning' });
    } finally { setBusy(null); refresh(); }
  };
  const remove = async (task: ImageTask) => {
    await removeModel(task, TASKS);
    toast({ title: `${LABEL[task].name} removed`, detail: 'It will download again the next time you use it.' });
    refresh();
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">Records, reminders, the care plan, the symptom checker, the vet assistant, care guides and breeds all work offline after your first visit. The photo checks need their model saved on this device first.</p>
      <ul className="divide-y divide-slate-200">
        {rows.map(r => {
          const mine = busy?.task === r.task;
          return (
            <li key={r.task} className="py-3 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[12rem]">
                <p className="font-semibold text-slate-900">{LABEL[r.task].name} <span className="font-normal text-slate-500">{mb(r.size)}</span></p>
                <p className="text-sm text-slate-600">{LABEL[r.task].what} {r.saved ? 'Saved for offline use.' : 'Not saved yet.'}</p>
                {mine && (
                  <div className="mt-2 h-1.5 rounded-full bg-slate-200 overflow-hidden" role="progressbar" aria-label={`Downloading ${LABEL[r.task].name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(busy!.progress * 100)}>
                    <div className="h-full bg-brand-500 transition-[width] duration-200" style={{ width: `${busy!.progress * 100}%` }} />
                  </div>
                )}
              </div>
              {r.saved
                ? <Button tone="quietDanger" className="h-10 text-sm" onClick={() => remove(r.task)} disabled={!!busy}>Remove</Button>
                : <Button tone="secondary" className="h-10 text-sm" onClick={() => download(r.task)} disabled={!!busy || !online}>{mine ? `${Math.round(busy!.progress * 100)}%` : 'Download for offline'}</Button>}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-slate-600">
        {engine ? `The image engine all photo checks share is saved (${mb(engine)}). ` : 'Saving the first photo check also saves the image engine they share (about 15 MB). '}
        {usage.used !== undefined && <>PetGuide uses <strong className="text-slate-900">{mb(usage.used) || 'under 1 MB'}</strong> on this device{usage.quota ? `, of about ${Math.round(usage.quota / 1e9)} GB the browser allows` : ''}.</>}
      </p>
      {!online && <p className="text-sm text-amber-800">You're offline, so downloads are paused.</p>}
      <InstallCard inline />
    </div>
  );
};

const DISMISS_KEY = 'petguide.installDismissed';

/** "Install PetGuide": shown when the browser offers it. On the dashboard it can be put away. */
export const InstallCard: React.FC<{ inline?: boolean }> = ({ inline }) => {
  const { canInstall } = usePwa();
  const [hidden, setHidden] = useState(() => !inline && localStorage.getItem(DISMISS_KEY) === '1');
  if (!canInstall || hidden || isInstalled()) return null;
  return (
    <div className={`rounded-2xl p-4 flex flex-wrap items-center gap-3 ${inline ? 'bg-raised' : 'bg-surface border border-slate-200'}`}>
      <p className="flex-1 min-w-[12rem] text-sm text-slate-700"><strong className="block text-slate-900">Install PetGuide</strong>Open it from your home screen or dock, like an app. It works offline.</p>
      {!inline && <Button tone="ghost" className="h-10 text-sm" onClick={() => { localStorage.setItem(DISMISS_KEY, '1'); setHidden(true); }}>Not now</Button>}
      <Button className="h-10 text-sm" onClick={install}>Install</Button>
    </div>
  );
};

/** A new version is ready: the owner chooses when to switch, so nothing reloads in the middle of typing. */
export const UpdatePrompt: React.FC = () => {
  const { updateReady } = usePwa();
  if (!updateReady) return null;
  return (
    <div role="status" className="bg-brand-50 border-b border-brand-100 px-4 sm:px-8 py-2.5 flex flex-wrap items-center gap-3">
      <p className="flex-1 min-w-[12rem] text-sm text-brand-900">A new version of PetGuide is ready.</p>
      <Button className="h-9 px-4 text-sm" onClick={applyUpdate}>Update</Button>
    </div>
  );
};
