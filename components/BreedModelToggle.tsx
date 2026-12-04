// Standard vs "High accuracy" breed model. Only shown when models/breeds_hq.* is deployed.
// The choice is a setting in the local database, so the breed scan and Data & Model screens share it.
import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getSetting, setSetting } from '../lib/db';
import { modelInfo, type ImageTask } from '../lib/imageModel';

export function useBreedModel() {
  const [hq, setHq] = useState<{ available: boolean; bytes?: number }>({ available: false });
  useEffect(() => { modelInfo('breeds_hq').then(setHq); }, []);
  const pref = useLiveQuery(() => getSetting<string>('breedModel'), []);
  const task: ImageTask = hq.available && pref === 'breeds_hq' ? 'breeds_hq' : 'breeds';
  const setTask = (t: ImageTask) => setSetting('breedModel', t);
  return { available: hq.available, mb: hq.bytes ? Math.round(hq.bytes / 1e6) : undefined, task, setTask };
}

/** `dark` for use on the photo-backed breed scan screen. */
export const BreedModelToggle: React.FC<{ model: ReturnType<typeof useBreedModel>; dark?: boolean; disabled?: boolean }> = ({ model, dark, disabled }) => {
  if (!model.available) return null;
  const on = model.task === 'breeds_hq';
  // The whole card is the switch, so the touch target is large.
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => model.setTask(on ? 'breeds' : 'breeds_hq')}
      className={`w-full flex items-start gap-3 rounded-2xl p-3 text-left transition-colors disabled:opacity-60 ${dark ? 'bg-white/10 border border-white/20 hover:bg-white/15' : 'bg-slate-50 border border-slate-200 hover:border-slate-300'}`}>
      <span aria-hidden="true" className={`relative shrink-0 mt-0.5 w-11 h-6 rounded-full transition-colors ${on ? 'bg-indigo-500' : dark ? 'bg-white/30' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
      </span>
      <span className="text-sm">
        <span className={`block font-semibold ${dark ? 'text-white' : 'text-slate-900'}`}>High accuracy model</span>
        <span className={`block ${dark ? 'text-slate-200' : 'text-slate-500'}`}>
          {model.mb ? `${model.mb} MB` : 'A large'} one-time download, then cached by the browser. Slower per photo, especially on phones.
        </span>
      </span>
    </button>
  );
};
