import React, { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pet } from '../types';
import type { View } from '../lib/routes';
import { NEEDS, needLabel } from '../lib/onboarding';
import { useCareHistory, timeAgo } from './Dashboard';
import { CarePlanList } from './CarePlan';
import { PET_LIBRARY_DATA } from './pet-library-data';
import {
  create, update, remove, restore, deletePet, deleteAllData, exportBackup, importBackup, parseBackup, setSetting, db, logActivity, MAX_BACKUP_BYTES,
  type ImportPreview, type Snapshot,
} from '../lib/db';
import { ageOf, fieldProblems, fmtKg, kgDecimals, ValidationError, type PetRec, type Species } from '../lib/schema';
import { weightTrend } from '../lib/alerts';
import { toDataUrl } from '../lib/photo';
import { MODEL_CACHE } from '../lib/modelCache';
import { download } from '../lib/store';
import { BREEDS } from '../data/breeds';
import { Field, inputCls, Button, Card, Modal, ConfirmDialog, Skeleton, CountUp, EmptyState, useToast } from './ui';
import { PetAvatar } from './Shell';
import { UserIcon, ScaleIcon, TrashIcon, ClockIcon, PlusIcon, ClipboardIcon } from './icons/ShellIcons';
import { DownloadIcon, UploadIcon, CameraIcon } from './icons/ActionIcons';
import { today } from './RecordSection';

type Draft = {
  name: string; species: Species; breed: string; birthDate: string; sex: '' | 'male' | 'female' | 'unknown'; neutered: '' | 'yes' | 'no';
  microchip: string; allergies: string; conditions: string; notes: string; photo?: string;
  activity: '' | 'low' | 'normal' | 'high'; needs: string[];
};

const toDraft = (p?: Pet | null): Draft => ({
  name: p?.name ?? '', species: p?.species ?? 'dog', breed: p?.breed ?? '', birthDate: p?.birthDate ?? '', sex: p?.sex ?? '',
  neutered: p?.neutered === undefined ? '' : p.neutered ? 'yes' : 'no', microchip: p?.microchip ?? '',
  allergies: p?.allergies.join(', ') ?? '', conditions: p?.conditions.join(', ') ?? '', notes: p?.notes ?? '', photo: p?.photo,
  activity: p?.activity ?? '', needs: p?.needs ?? [],
});
const list = (v: string) => v.split(',').map(s => s.trim()).filter(Boolean);
const fromDraft = (d: Draft) => {
  const breed = BREEDS.find(b => b.name.toLowerCase() === d.breed.trim().toLowerCase());
  return {
    name: d.name.trim(), species: d.species, breed: d.breed.trim(),
    ...(breed && { lifespan: breed.lifespan }),
    birthDate: d.birthDate || undefined, sex: d.sex || undefined, neutered: d.neutered ? d.neutered === 'yes' : undefined,
    microchip: d.microchip.trim() || undefined, allergies: list(d.allergies), conditions: list(d.conditions), notes: d.notes.trim() || undefined, photo: d.photo,
    activity: d.activity || undefined, needs: d.needs,
  };
};

// ---------- profile form (create and edit) ----------

const PetForm: React.FC<{ pet?: Pet; onSaved: (p: PetRec) => void; onCancel?: () => void }> = ({ pet, onSaved, onCancel }) => {
  const toast = useToast();
  const [d, setD] = useState<Draft>(() => toDraft(pet));
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const initial = useMemo(() => JSON.stringify(toDraft(pet)), [pet]);
  const dirty = JSON.stringify(d) !== initial;

  const ts = new Date().toISOString();
  const errors = fieldProblems('pets', { ...fromDraft(d), id: 'draft', createdAt: ts, updatedAt: ts } as Partial<PetRec>);
  const err = (k: string) => (submitted || touched.has(k) ? errors[k] : undefined);
  const blur = (k: string) => () => setTouched(t => new Set(t).add(k));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD(x => ({ ...x, [k]: v }));
  const age = ageOf(d.birthDate);

  const pickPhoto = async (f?: File) => {
    if (!f) return;
    try { set('photo', await toDataUrl(f, 320)); } catch (e) { toast({ title: 'That photo couldn\'t be used', detail: (e as Error).message, tone: 'warning' }); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length) { document.getElementById(`pet-${Object.keys(errors)[0]}`)?.focus(); return; }
    setBusy(true);
    try {
      const data = fromDraft(d) as Omit<PetRec, 'id' | 'createdAt' | 'updatedAt'>;
      const rec = pet ? await update('pets', pet.id, data) : await create('pets', data);
      if (!pet) await logActivity('Profile', `${rec.name} the ${rec.breed}`, rec.id);
      toast({ title: pet ? 'Profile saved' : `${rec.name} added`, tone: 'success' });
      setTouched(new Set()); setSubmitted(false);
      onSaved(rec);
    } catch (e2) {
      toast({ title: 'Could not save', detail: e2 instanceof ValidationError ? e2.problems.join('. ') : (e2 as Error).message, tone: 'warning' });
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="flex items-center gap-4">
        <div className="relative">
          {d.photo ? <img src={d.photo} alt="" className="w-20 h-20 rounded-full object-cover" /> : <PetAvatar pet={{ name: d.name || '?' } as Pet} size="w-20 h-20 text-3xl" />}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" tone="secondary" onClick={() => fileRef.current?.click()} className="h-10 px-4"><CameraIcon className="w-4 h-4" />{d.photo ? 'Change photo' : 'Add photo'}</Button>
          {d.photo && <Button type="button" tone="ghost" onClick={() => set('photo', undefined)} className="h-10 px-3">Remove</Button>}
          <input name="photo" ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => pickPhoto(e.target.files?.[0])} aria-label="Pet photo" />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <Field id="pet-name" label="Name" error={err('name')}>
          <input value={d.name} onChange={e => set('name', e.target.value)} onBlur={blur('name')} maxLength={40} className={inputCls(!!err('name'))} autoComplete="off" />
        </Field>
        <fieldset>
          <legend className="block text-sm font-medium text-slate-700 mb-1.5">Species</legend>
          <div className="inline-flex w-full rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="Species">
            {(['dog', 'cat', 'other'] as const).map(s => (
              <button type="button" key={s} role="radio" aria-checked={d.species === s} onClick={() => set('species', s)}
                className={`flex-1 h-9 rounded-lg text-sm font-semibold capitalize transition ${d.species === s ? 'bg-surface shadow-lift text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}>{s}</button>
            ))}
          </div>
        </fieldset>
        <Field id="pet-breed" label="Breed or kind" error={err('breed')} hint="Pick from the list for breed-specific advice, or type your own.">
          <input value={d.breed} onChange={e => set('breed', e.target.value)} onBlur={blur('breed')} list="breed-list" className={inputCls(!!err('breed'))} autoComplete="off" />
        </Field>
        <datalist id="breed-list">{BREEDS.filter(b => d.species === 'other' || b.species === d.species).map(b => <option key={b.id} value={b.name} />)}</datalist>
        <Field id="pet-birthDate" label="Birthday" error={err('birthDate')} hint={age ? `${age.text} old` : 'An estimate is fine.'}>
          <input type="date" value={d.birthDate} max={today()} onChange={e => set('birthDate', e.target.value)} onBlur={blur('birthDate')} className={inputCls(!!err('birthDate'))} />
        </Field>
        <Field id="pet-sex" label="Sex">
          <select value={d.sex} onChange={e => set('sex', e.target.value as Draft['sex'])} className={inputCls()}>
            <option value="">Not set</option><option value="female">Female</option><option value="male">Male</option><option value="unknown">Unknown</option>
          </select>
        </Field>
        <Field id="pet-neutered" label="Neutered or spayed">
          <select value={d.neutered} onChange={e => set('neutered', e.target.value as Draft['neutered'])} className={inputCls()}>
            <option value="">Not set</option><option value="yes">Yes</option><option value="no">No</option>
          </select>
        </Field>
        <Field id="pet-microchip" label="Microchip number" error={err('microchip')} hint="Printed on the lost-pet poster.">
          <input value={d.microchip} onChange={e => set('microchip', e.target.value)} onBlur={blur('microchip')} inputMode="numeric" className={inputCls(!!err('microchip'))} autoComplete="off" />
        </Field>
        <Field id="pet-allergies" label="Allergies" hint="Separate with commas.">
          <input value={d.allergies} onChange={e => set('allergies', e.target.value)} className={inputCls()} placeholder="e.g. chicken, flea saliva" />
        </Field>
        <Field id="pet-conditions" label="Ongoing conditions" hint="Separate with commas." className="sm:col-span-2">
          <input value={d.conditions} onChange={e => set('conditions', e.target.value)} className={inputCls()} placeholder="e.g. arthritis" />
        </Field>
        <Field id="pet-activity" label="Activity level">
          <select value={d.activity} onChange={e => set('activity', e.target.value as Draft['activity'])} className={inputCls()}>
            <option value="">Not set</option><option value="low">Takes it easy</option><option value="normal">Normal</option><option value="high">Very active</option>
          </select>
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="block text-sm font-medium text-slate-700 mb-1.5">Care needs</legend>
          <div className="flex flex-wrap gap-2">
            {NEEDS.map(n => {
              const on = d.needs.includes(n.id);
              return (
                <button type="button" key={n.id} aria-pressed={on} onClick={() => setD(x => ({ ...x, needs: x.needs.includes(n.id) ? x.needs.filter(y => y !== n.id) : [...x.needs, n.id] }))}
                  className={`press min-h-[2.5rem] px-3.5 rounded-full border text-sm font-semibold ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-surface text-slate-700 hover:border-slate-400'}`}>{n.label}</button>
              );
            })}
          </div>
        </fieldset>
        <Field id="pet-notes" label="Notes" className="sm:col-span-2">
          <textarea value={d.notes} onChange={e => set('notes', e.target.value)} className={`${inputCls()} h-24 py-2.5`} />
        </Field>
      </div>
      {err('photo') && <p className="text-sm text-red-700">{err('photo')}</p>}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
        {onCancel && <Button type="button" tone="secondary" onClick={onCancel}>Cancel</Button>}
        {pet && dirty && <Button type="button" tone="ghost" onClick={() => { setD(toDraft(pet)); setTouched(new Set()); setSubmitted(false); }}>Discard changes</Button>}
        <Button type="submit" disabled={busy || (!!pet && !dirty)}>{pet ? (dirty ? 'Save changes' : 'Saved') : 'Add pet'}</Button>
      </div>
    </form>
  );
};

// ---------- weight chart ----------

const WeightChart: React.FC<{ points: { date: string; kg: number }[] }> = ({ points }) => {
  if (points.length < 2) return null;
  const W = 600, H = 180, P = 28;
  const t = points.map(p => new Date(p.date + 'T00:00:00').getTime());
  const ks = points.map(p => p.kg);
  const [t0, t1] = [Math.min(...t), Math.max(...t)];
  const pad = Math.max(0.2, (Math.max(...ks) - Math.min(...ks)) * 0.15);
  const [k0, k1] = [Math.min(...ks) - pad, Math.max(...ks) + pad];
  // Same-day weigh-ins have no time span, so fall back to even spacing.
  const xs = t1 > t0 ? t.map(v => P + ((v - t0) / (t1 - t0)) * (W - 2 * P)) : t.map((_, i) => P + (i / (t.length - 1)) * (W - 2 * P));
  const y = (v: number) => H - P - ((v - k0) / (k1 - k0)) * (H - 2 * P);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${xs[i].toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ');
  const area = `${path} L${xs[xs.length - 1]},${H - P} L${xs[0]},${H - P} Z`;
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Weight from ${fmtKg(points[0].kg)} on ${points[0].date} to ${fmtKg(points[points.length - 1].kg)} on ${points[points.length - 1].date}`}>
        {[k0 + pad, k1 - pad].map((v, i) => (
          <g key={i}>
            <line x1={P} x2={W - P} y1={y(v)} y2={y(v)} className="stroke-slate-200" strokeDasharray="4 4" />
            <text x={P} y={y(v) - 6} className="fill-slate-500 text-[11px]">{fmtKg(v)}</text>
          </g>
        ))}
        <path d={area} className="fill-brand-500/10 animate-fade-in" />
        <path d={path} pathLength={1} className="line-draw stroke-brand-600" fill="none" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => <circle key={i} cx={xs[i]} cy={y(p.kg)} r={4} className="fill-surface stroke-brand-600 animate-fade-in" strokeWidth={2} style={{ animationDelay: `${300 + i * 40}ms` }}><title>{`${p.date}: ${fmtKg(p.kg)}`}</title></circle>)}
        <text x={P} y={H - 6} className="fill-slate-500 text-[11px]">{fmt(t0)}</text>
        <text x={W - P} y={H - 6} textAnchor="end" className="fill-slate-500 text-[11px]">{fmt(t1)}</text>
      </svg>
    </figure>
  );
};

const WeightCard: React.FC<{ pet: Pet }> = ({ pet }) => {
  const toast = useToast();
  const weights = useLiveQuery(() => db.t('weights').where('[petId+date]').between([pet.id, ''], [pet.id, '￿']).toArray(), [pet.id]);
  const [kg, setKg] = useState('');
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg');
  const [date, setDate] = useState(today());
  const [submitted, setSubmitted] = useState(false);
  const value = unit === 'lb' ? Number(kg) * 0.4536 : Number(kg);
  const ts = new Date().toISOString();
  const errors = fieldProblems('weights', { petId: pet.id, id: 'x', createdAt: ts, updatedAt: ts, date, kg: kg.trim() ? Math.round(value * 100) / 100 : NaN });
  const latest = weights?.[weights.length - 1];
  const prev = weights?.[weights.length - 2];
  const trend = weights ? weightTrend(weights) : undefined;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length) return;
    try {
      await create('weights', { petId: pet.id, date, kg: Math.round(value * 100) / 100 });
      setKg(''); setSubmitted(false);
      toast({ title: 'Weight logged', tone: 'success' });
    } catch (err) {
      toast({ title: 'Could not save', detail: (err as Error).message, tone: 'warning' });
    }
  };
  const del = async (id: string, label: string) => {
    const snap = await remove('weights', id);
    toast({ title: `Deleted ${label}`, action: { label: 'Undo', onClick: () => { restore(snap); } } });
  };

  return (
    <Card className="p-5 sm:p-6" id="weight">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2"><ScaleIcon className="w-5 h-5 text-peach-500" /><h2 className="font-bold text-slate-900">Weight</h2></div>
        {latest && (
          <div className="text-right">
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums"><CountUp value={latest.kg} decimals={kgDecimals(latest.kg)} /> kg</p>
            {prev && <p className="text-xs font-semibold text-slate-500">{latest.kg >= prev.kg ? '+' : '−'}{fmtKg(Math.abs(latest.kg - prev.kg), latest.kg)} since {prev.date}</p>}
          </div>
        )}
      </div>
      <form onSubmit={add} noValidate className="mt-4 grid grid-cols-[1fr_auto] gap-2 items-start">
        <div>
          <label htmlFor="w-kg" className="sr-only">Weight</label>
          <input id="w-kg" value={kg} onChange={e => setKg(e.target.value)} inputMode="decimal" type="number" step="any" min="0" placeholder="Weight"
            className={inputCls(submitted && !!errors.kg)} aria-invalid={(submitted && !!errors.kg) || undefined} aria-describedby={submitted && errors.kg ? 'w-err' : undefined} />
        </div>
        <select name="unit" value={unit} onChange={e => setUnit(e.target.value as 'kg' | 'lb')} className={`${inputCls()} w-20`} aria-label="Unit"><option value="kg">kg</option><option value="lb">lb</option></select>
        <div>
          <label htmlFor="w-date" className="sr-only">Date</label>
          <input id="w-date" type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} className={inputCls(submitted && !!errors.date)} />
        </div>
        <Button type="submit" className="w-20 px-0">Log</Button>
      </form>
      {submitted && (errors.kg || errors.date) && <p id="w-err" className="mt-2 text-sm text-red-700 animate-fade-in">{errors.kg ?? errors.date}</p>}
      <div className="mt-5">
        {weights === undefined ? <Skeleton className="h-40 w-full" />
          : weights.length === 0 ? <p className="text-sm text-slate-500">No weights yet. Log one now and again in a few weeks to see the trend.</p>
          : weights.length === 1 ? <p className="text-sm text-slate-500">One weigh-in so far. Log another to see a chart.</p>
          : <WeightChart points={weights} />}
      </div>
      {trend?.fast && (
        <div role="status" className="mt-3 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
          <p className="font-semibold">{pet.name}'s weight {trend.change > 0 ? 'went up' : 'went down'} {Math.round(Math.abs(trend.change) * 100)}% in {trend.days} days</p>
          <p className="mt-1">{fmtKg(trend.first.kg)} on {trend.first.date} to {fmtKg(trend.last.kg)} on {trend.last.date}. That is faster than the slow, steady change vets usually aim for. If it wasn't planned, mention it to your vet, and go sooner if {pet.name} is also off food, drinking more or unusually tired.</p>
          <p className="mt-2 text-xs">Care note: Overweight pets and weight loss · <q className="italic">aim for a slow loss of about 1-2% of body weight per week</q></p>
        </div>
      )}
      {weights && weights.length > 1 && <p className="mt-3 text-xs text-slate-500">No ideal-weight band is drawn: PetGuide's breed notes don't include healthy weight ranges, so ask your vet what {pet.name}'s target should be.</p>}
      {weights && weights.length > 0 && (
        <details className="mt-3 group">
          <summary className="cursor-pointer text-sm font-semibold text-slate-600 hover:text-slate-900 h-11 flex items-center">All weigh-ins ({weights.length})</summary>
          <ul className="divide-y divide-slate-200 text-sm">
            {[...weights].reverse().map(w => (
              <li key={w.id} className="flex items-center justify-between py-2">
                <span className="text-slate-600">{w.date}</span>
                <span className="flex items-center gap-2"><span className="font-semibold tabular-nums text-slate-900">{fmtKg(w.kg)}</span>
                  <button onClick={() => del(w.id, `${fmtKg(w.kg)} on ${w.date}`)} className="w-10 h-10 grid place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700" aria-label={`Delete ${fmtKg(w.kg)} on ${w.date}`}><TrashIcon className="w-4 h-4" /></button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
};

// ---------- care history ----------

const Timeline: React.FC<{ pet: Pet; now: Date }> = ({ pet, now }) => {
  const items = useCareHistory(pet.id, 25);
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center gap-2 mb-4"><ClockIcon className="w-5 h-5 text-peach-600" /><h2 className="font-display text-lg font-semibold text-slate-900">Care history</h2></div>
      {items === undefined ? <div className="space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
        : items.length === 0 ? <p className="text-sm text-slate-600">Weights, vaccinations, vet visits, finished reminders, scans and symptom checks for {pet.name} will line up here.</p>
        : (
          <ol className="relative border-l-2 border-slate-200 ml-2 space-y-4">
            {items.map(it => (
              <li key={it.id} className="pl-5 relative">
                <span className={`absolute -left-[7px] top-1.5 w-3 h-3 rounded-full ring-4 ring-surface ${it.dot}`} aria-hidden="true" />
                <p className="text-sm text-slate-800"><span className="font-semibold">{it.kind}</span>: {it.text}</p>
                <p className="text-xs text-slate-500 mt-0.5">{it.at.length === 10 ? new Date(it.at + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : timeAgo(it.at, now)}</p>
              </li>
            ))}
          </ol>
        )}
    </Card>
  );
};

// ---------- your data: backup, restore, delete ----------

/** Backup, restore and delete-all (Settings); with a pet, just "remove this pet" (its profile). */
export const DataCard: React.FC<{ pet?: Pet | null }> = ({ pet }) => {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ raw: unknown; result: ImportPreview; name: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [alsoModels, setAlsoModels] = useState(false);

  const doExport = async () => {
    const b = await exportBackup();
    download(`petguide-backup-${b.exportedAt.slice(0, 10)}.json`, JSON.stringify(b, null, 1), 'application/json');
    toast({ title: 'Backup downloaded', detail: 'It includes every pet, record, photo and care-plan choice in this account.', tone: 'success' });
  };
  const pick = async (f?: File) => {
    if (!f) return;
    if (fileRef.current) fileRef.current.value = '';
    // Size first, so a huge file is never read into memory; then strict checks in importBackup (nothing is written yet).
    const parsed = f.size > MAX_BACKUP_BYTES ? { error: 'This file is too large to be a PetGuide backup' } : parseBackup(await f.text());
    if ('error' in parsed) return toast({ title: parsed.error, detail: 'Choose the .json file you downloaded from Settings.', tone: 'warning' });
    setPreview({ raw: parsed.raw, result: await importBackup(parsed.raw), name: f.name });
    setPreviewOpen(true);
  };
  const doImport = async () => {
    if (!preview) return;
    const r = await importBackup(preview.raw, { dryRun: false });
    setPreviewOpen(false);
    toast(r.ok ? { title: 'Backup restored', tone: 'success' } : { title: 'Restore failed', detail: r.errors[0], tone: 'warning' });
  };
  const doDelete = async () => {
    setConfirm(false);
    if (pet) {
      const snap: Snapshot = await deletePet(pet.id);
      toast({ title: `Removed ${pet.name}`, action: { label: 'Undo', onClick: async () => { await restore(snap); await setSetting('currentPetId', pet.id); } } });
    } else {
      const b = await exportBackup();
      await deleteAllData(localStorage, { session: sessionStorage, cacheNames: alsoModels ? [MODEL_CACHE] : [] });
      toast({ title: 'All data deleted', detail: alsoModels ? 'Saved photo-check downloads were removed too.' : undefined, action: { label: 'Undo', onClick: () => { importBackup(b, { dryRun: false }); } } });
    }
  };
  const counts = Object.entries(preview?.result.counts ?? {}) as [string, { add: number; replace: number } | undefined][];
  const total = counts.reduce((n, [, c]) => n + (c?.add ?? 0) + (c?.replace ?? 0), 0);

  const dialog = (
    <ConfirmDialog open={confirm} onCancel={() => setConfirm(false)} onConfirm={doDelete}
      title={pet ? `Remove ${pet.name}?` : 'Delete all your data?'}
      confirmLabel={pet ? `Remove ${pet.name}` : 'Delete everything'}
      body={pet
        ? `This removes ${pet.name}'s profile and every weight, medicine, vaccination, visit, reminder, scan and plan that belongs to them. You can undo for a few seconds.`
        : (
          <>
            <p>This removes every pet, record, photo, care-plan choice, saved label and setting in this account from this browser. Download a backup first if you might want it back. You can undo for a few seconds.</p>
            <label className="mt-4 flex items-start gap-3 cursor-pointer text-slate-700">
              <input type="checkbox" name="also-models" checked={alsoModels} onChange={e => setAlsoModels(e.target.checked)} className="mt-0.5 w-5 h-5 accent-brand-600" />
              <span>Also remove the photo checks saved for offline use. They hold no personal data and download again when you next use them.</span>
            </label>
          </>
        )} />
  );

  if (pet) {
    return (
      <Card className="p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-slate-900">Remove {pet.name}</h2>
        <p className="text-sm text-slate-600 mt-1">Deletes this profile and all of its records. Your other pets aren't affected.</p>
        <Button tone="quietDanger" className="mt-3 -ml-3" onClick={() => setConfirm(true)}><TrashIcon className="w-5 h-5" />Remove {pet.name}</Button>
        {dialog}
      </Card>
    );
  }

  return (
    <div>
      <p className="text-sm text-slate-600">Everything is stored only in this browser, and it isn't encrypted. Download a backup to keep it safe or move it to another device. The backup file can be read by anyone who has it, so keep it somewhere private.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button tone="secondary" onClick={doExport}><DownloadIcon className="w-5 h-5" />Download backup</Button>
        <Button tone="secondary" onClick={() => fileRef.current?.click()}><UploadIcon className="w-5 h-5" />Restore from backup</Button>
        <input name="backup" ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={e => pick(e.target.files?.[0])} aria-label="Backup file" />
      </div>
      <div className="mt-5 pt-5 border-t border-slate-200">
        <Button tone="quietDanger" className="-ml-3" onClick={() => setConfirm(true)}><TrashIcon className="w-5 h-5" />Delete all my data</Button>
      </div>

      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Restore this backup?"
        footer={<><Button tone="secondary" onClick={() => setPreviewOpen(false)}>Cancel</Button>{preview?.result.ok && <Button onClick={doImport}>Restore {total} records</Button>}</>}>
        {preview && (preview.result.ok ? (
          <div className="text-sm text-slate-600 space-y-3">
            <p>Checked <strong className="text-slate-900">{preview.name}</strong>: the checksum matches and every record is valid. Nothing has been changed yet.</p>
            <table className="w-full">
              <thead className="text-left text-slate-500"><tr><th className="font-medium py-1">Records</th><th className="font-medium text-right">New</th><th className="font-medium text-right">Replaces</th></tr></thead>
              <tbody>
                {counts.filter(([, c]) => c && c.add + c.replace > 0).map(([t, c]) => (
                  <tr key={t} className="border-t border-slate-200"><td className="py-1.5 capitalize">{t.replace(/([A-Z])/g, ' $1').toLowerCase()}</td><td className="text-right tabular-nums">{c!.add}</td><td className="text-right tabular-nums">{c!.replace}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-slate-500">Records with the same ID are replaced by the backup's version. Nothing is deleted.</p>
          </div>
        ) : (
          <div className="text-sm">
            <p className="text-red-700 font-semibold">This backup can't be restored.</p>
            <ul className="mt-2 list-disc pl-5 text-slate-600 space-y-1">{preview.result.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          </div>
        ))}
      </Modal>
      {dialog}
    </div>
  );
};

// ---------- sample pet ----------

/** Loads a clearly labelled example pet so people can explore the app before entering their own. */
async function loadSamplePet() {
  const d = (daysAgo: number) => { const x = new Date(Date.now() - daysAgo * 86_400_000); return isoDay(x); };
  const isoDay = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const pet = await create('pets', {
    name: 'Biscuit (sample)', species: 'dog', breed: 'Beagle', lifespan: '12-15 years', birthDate: d(4 * 365 + 40), sex: 'female', neutered: true,
    allergies: [], conditions: [], notes: 'Sample pet with made-up records, for trying the app. Delete it from this page when you are done.',
  });
  for (const [days, kg] of [[90, 11.2], [60, 11.6], [30, 11.9], [3, 12.1]] as const) await create('weights', { petId: pet.id, date: d(days), kg });
  await create('vaccinations', { petId: pet.id, name: 'Rabies', date: d(355), nextDue: d(-10) });
  await create('medications', { petId: pet.id, name: 'Heartworm chew', dose: '1 chew', times: ['09:00'], everyNDays: 30, start: d(20) });
  await create('reminders', { petId: pet.id, title: 'Nail trim', type: 'grooming', dueAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), repeat: 'monthly', done: false });
  await setSetting('currentPetId', pet.id);
  await logActivity('Profile', 'Loaded the sample pet', pet.id);
}

// ---------- breed details ----------

const BreedCard: React.FC<{ pet: Pet }> = ({ pet }) => {
  const b = BREEDS.find(x => x.name === pet.breed);
  const lib = !b ? PET_LIBRARY_DATA.find(x => x.name.toLowerCase() === pet.breed.toLowerCase()) : undefined;
  if (!b && !lib) return null;
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-slate-900">About the {pet.breed}</h2>
      {b ? (
        <dl className="mt-3 space-y-3 text-sm">
          <div><dt className="font-semibold text-slate-900">Typical lifespan</dt><dd className="text-slate-700">{b.lifespan}</dd></div>
          <div><dt className="font-semibold text-slate-900">Coat</dt><dd className="text-slate-700 capitalize">{b.coat}</dd></div>
          <div><dt className="font-semibold text-slate-900">Eating</dt><dd className="text-slate-700">{b.eating}</dd></div>
          <div><dt className="font-semibold text-slate-900">Home and exercise</dt><dd className="text-slate-700">{b.living}</dd></div>
          <div><dt className="font-semibold text-slate-900">Seen more often in this breed</dt><dd className="text-slate-700">{b.predispositions.join(', ')}</dd></div>
        </dl>
      ) : (
        <dl className="mt-3 space-y-3 text-sm">
          <div><dt className="font-semibold text-slate-900">Temperament</dt><dd className="text-slate-700">{lib!.details.temperament}</dd></div>
          <div><dt className="font-semibold text-slate-900">Care</dt><dd className="text-slate-700">{lib!.details.careRequirements}</dd></div>
        </dl>
      )}
      <p className="mt-4 text-xs text-slate-500">Breed background, not a diagnosis of {pet.name}. Your vet knows {pet.name} best.</p>
    </Card>
  );
};

// ---------- screen ----------

export const PetProfile: React.FC<{ pet: Pet | null; pets: Pet[]; now: Date; navigate: (v: View) => void; onSelectPet: (id: string) => void }> = ({ pet, pets, now, navigate, onSelectPet }) => {
  const toast = useToast();
  const age = ageOf(pet?.birthDate, now);

  if (!pet) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-8 py-10">
        <Card className="p-6 sm:p-8">
          <EmptyState icon={<UserIcon />} title="No pets yet"
            action={
              <div className="flex flex-col sm:flex-row gap-2 justify-center">
                <Button onClick={() => navigate('onboarding')}><PlusIcon className="w-4 h-4" />Add your pet</Button>
                <Button tone="secondary" onClick={async () => { await loadSamplePet(); toast({ title: 'Sample pet loaded', detail: 'Biscuit is made-up data. Remove it from the profile when you are done.' }); navigate('dashboard'); }}>Load a sample pet</Button>
              </div>
            }>
            Add your own pet, or look around with a made-up beagle. To bring back a backup, open Settings.
          </EmptyState>
        </Card>
      </div>
    );
  }

  const facts = [
    pet.allergies.length ? ['Allergies', pet.allergies.join(', ')] : null,
    pet.conditions.length ? ['Conditions', pet.conditions.join(', ')] : null,
    pet.microchip ? ['Microchip', pet.microchip] : null,
    pet.neutered !== undefined ? ['Neutered', pet.neutered ? 'Yes' : 'No'] : null,
  ].filter(Boolean) as [string, string][];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-6">
      {pets.length > 1 && (
        <nav aria-label="Your pets" className="flex gap-2 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          {pets.map(p => (
            <button key={p.id} onClick={() => onSelectPet(p.id)} aria-current={p.id === pet.id ? 'true' : undefined}
              className={`press shrink-0 flex items-center gap-2 h-11 pl-1.5 pr-4 rounded-full border text-sm font-semibold ${p.id === pet.id ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 bg-surface text-slate-700 hover:border-slate-300'}`}>
              <PetAvatar pet={p} size="w-8 h-8 text-sm" />{p.name}
            </button>
          ))}
        </nav>
      )}
      <header className="flex flex-wrap items-center gap-5">
        <PetAvatar pet={pet} size="w-20 h-20 sm:w-24 sm:h-24 text-3xl" />
        <div className="flex-1 min-w-0">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-slate-900 truncate">{pet.name}</h1>
          <p className="text-slate-600 mt-0.5">{[pet.breed, age && `${age.text} old`, pet.lifespan && `typical lifespan ${pet.lifespan}`].filter(Boolean).join(', ')}</p>
          {(!!pet.needs?.length || facts.length > 0) && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {(pet.needs ?? []).map(n => <li key={n} className="px-2.5 py-1 rounded-full bg-peach-100 text-peach-700 text-xs font-semibold">{needLabel(n)}</li>)}
              {facts.map(([k, v]) => <li key={k} className="px-2.5 py-1 rounded-full bg-raised border border-slate-200 text-slate-700 text-xs"><span className="font-semibold">{k}:</span> {v}</li>)}
            </ul>
          )}
        </div>
        <div className="flex gap-2">
          <Button tone="secondary" onClick={() => navigate('health_log')}><ClipboardIcon className="w-4 h-4" />Records</Button>
          <Button tone="secondary" onClick={() => navigate('onboarding')}><PlusIcon className="w-4 h-4" />Add a pet</Button>
        </div>
      </header>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] gap-5 items-start">
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">Recommended for {pet.name}</h2>
            <CarePlanList pet={pet} now={now} onOpen={v => navigate(v)} />
            <p className="mt-4 text-xs text-slate-500">General care based on the profile, not a diagnosis. If you're worried, call your vet.</p>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">Details</h2>
            <PetForm key={pet.id} pet={pet} onSaved={() => {}} />
          </Card>
          <DataCard pet={pet} />
        </div>
        <div className="space-y-5 order-first lg:order-none">
          <WeightCard pet={pet} />
          <BreedCard pet={pet} />
          <Timeline pet={pet} now={now} />
        </div>
      </div>
    </div>
  );
};
