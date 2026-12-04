import React, { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pet, FeatureView } from '../types';
import {
  create, update, remove, restore, deletePet, deleteAllData, exportBackup, importBackup, setSetting, db, logActivity,
  type ImportPreview, type Snapshot,
} from '../lib/db';
import { ageOf, fieldProblems, ValidationError, type PetRec, type Species } from '../lib/schema';
import { toDataUrl } from '../lib/imageModel';
import { download } from '../lib/store';
import { BREEDS } from '../data/breeds';
import { PageHeader, Field, inputCls, Button, Card, Modal, ConfirmDialog, Skeleton, CountUp, useToast } from './ui';
import { PetAvatar } from './Shell';
import { UserIcon, ScaleIcon, TrashIcon, ClockIcon, PlusIcon } from './icons/ShellIcons';
import { DownloadIcon, UploadIcon, CameraIcon } from './icons/ActionIcons';
import { today } from './RecordSection';

type View = FeatureView | 'dashboard' | 'analyzer';
type Draft = {
  name: string; species: Species; breed: string; birthDate: string; sex: '' | 'male' | 'female' | 'unknown'; neutered: '' | 'yes' | 'no';
  microchip: string; allergies: string; conditions: string; notes: string; photo?: string;
};

const toDraft = (p?: Pet | null): Draft => ({
  name: p?.name ?? '', species: p?.species ?? 'dog', breed: p?.breed ?? '', birthDate: p?.birthDate ?? '', sex: p?.sex ?? '',
  neutered: p?.neutered === undefined ? '' : p.neutered ? 'yes' : 'no', microchip: p?.microchip ?? '',
  allergies: p?.allergies.join(', ') ?? '', conditions: p?.conditions.join(', ') ?? '', notes: p?.notes ?? '', photo: p?.photo,
});
const list = (v: string) => v.split(',').map(s => s.trim()).filter(Boolean);
const fromDraft = (d: Draft) => {
  const breed = BREEDS.find(b => b.name.toLowerCase() === d.breed.trim().toLowerCase());
  return {
    name: d.name.trim(), species: d.species, breed: d.breed.trim(),
    ...(breed && { lifespan: breed.lifespan }),
    birthDate: d.birthDate || undefined, sex: d.sex || undefined, neutered: d.neutered ? d.neutered === 'yes' : undefined,
    microchip: d.microchip.trim() || undefined, allergies: list(d.allergies), conditions: list(d.conditions), notes: d.notes.trim() || undefined, photo: d.photo,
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
    try { set('photo', await toDataUrl(f, 320)); } catch { toast({ title: 'That file could not be read as an image', tone: 'warning' }); }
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
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => pickPhoto(e.target.files?.[0])} aria-label="Pet photo" />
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
                className={`flex-1 h-9 rounded-lg text-sm font-semibold capitalize transition ${d.species === s ? 'bg-surface shadow-soft text-indigo-700' : 'text-slate-600 hover:text-slate-900'}`}>{s}</button>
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
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Weight from ${points[0].kg} kg on ${points[0].date} to ${points[points.length - 1].kg} kg on ${points[points.length - 1].date}`}>
        {[k0 + pad, k1 - pad].map((v, i) => (
          <g key={i}>
            <line x1={P} x2={W - P} y1={y(v)} y2={y(v)} className="stroke-slate-200" strokeDasharray="4 4" />
            <text x={P} y={y(v) - 6} className="fill-slate-500 text-[11px]">{v.toFixed(1)} kg</text>
          </g>
        ))}
        <path d={area} className="fill-indigo-500/10 animate-fade-in" />
        <path d={path} pathLength={1} className="line-draw stroke-indigo-600" fill="none" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => <circle key={i} cx={xs[i]} cy={y(p.kg)} r={4} className="fill-surface stroke-indigo-600 animate-fade-in" strokeWidth={2} style={{ animationDelay: `${300 + i * 40}ms` }}><title>{`${p.date}: ${p.kg} kg`}</title></circle>)}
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
        <div className="flex items-center gap-2"><ScaleIcon className="w-5 h-5 text-coral-500" /><h2 className="font-bold text-slate-900">Weight</h2></div>
        {latest && (
          <div className="text-right">
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums"><CountUp value={latest.kg} decimals={1} /> kg</p>
            {prev && <p className="text-xs font-semibold text-slate-500">{latest.kg >= prev.kg ? '+' : ''}{(latest.kg - prev.kg).toFixed(1)} kg since {prev.date}</p>}
          </div>
        )}
      </div>
      <form onSubmit={add} noValidate className="mt-4 grid grid-cols-[1fr_auto] gap-2 items-start">
        <div>
          <label htmlFor="w-kg" className="sr-only">Weight</label>
          <input id="w-kg" value={kg} onChange={e => setKg(e.target.value)} inputMode="decimal" type="number" step="any" min="0" placeholder="Weight"
            className={inputCls(submitted && !!errors.kg)} aria-invalid={(submitted && !!errors.kg) || undefined} aria-describedby={submitted && errors.kg ? 'w-err' : undefined} />
        </div>
        <select value={unit} onChange={e => setUnit(e.target.value as 'kg' | 'lb')} className={`${inputCls()} w-20`} aria-label="Unit"><option value="kg">kg</option><option value="lb">lb</option></select>
        <div>
          <label htmlFor="w-date" className="sr-only">Date</label>
          <input id="w-date" type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} className={inputCls(submitted && !!errors.date)} />
        </div>
        <Button type="submit" className="w-20 px-0"><PlusIcon className="w-4 h-4" />Log</Button>
      </form>
      {submitted && (errors.kg || errors.date) && <p id="w-err" className="mt-2 text-sm text-red-700 animate-fade-in">{errors.kg ?? errors.date}</p>}
      <div className="mt-5">
        {weights === undefined ? <Skeleton className="h-40 w-full" />
          : weights.length === 0 ? <p className="text-sm text-slate-500">No weights yet. Log one now and again in a few weeks to see the trend.</p>
          : weights.length === 1 ? <p className="text-sm text-slate-500">One weigh-in so far. Log another to see a chart.</p>
          : <WeightChart points={weights} />}
      </div>
      {weights && weights.length > 0 && (
        <details className="mt-3 group">
          <summary className="cursor-pointer text-sm font-semibold text-slate-600 hover:text-slate-900 h-11 flex items-center">All weigh-ins ({weights.length})</summary>
          <ul className="divide-y divide-slate-200 text-sm">
            {[...weights].reverse().map(w => (
              <li key={w.id} className="flex items-center justify-between py-2">
                <span className="text-slate-600">{w.date}</span>
                <span className="flex items-center gap-2"><span className="font-semibold tabular-nums text-slate-900">{w.kg} kg</span>
                  <button onClick={() => del(w.id, `${w.kg} kg on ${w.date}`)} className="w-10 h-10 grid place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700" aria-label={`Delete ${w.kg} kg on ${w.date}`}><TrashIcon className="w-4 h-4" /></button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
};

// ---------- health timeline ----------

const Timeline: React.FC<{ pet: Pet }> = ({ pet }) => {
  const items = useLiveQuery(async () => {
    const q = <T extends 'weights' | 'vaccinations' | 'vetVisits' | 'symptomChecks' | 'skinScans' | 'medications' | 'plans'>(t: T) => db.t(t).where('petId').equals(pet.id).toArray();
    const [w, v, vv, sc, sk, m, pl] = await Promise.all([q('weights'), q('vaccinations'), q('vetVisits'), q('symptomChecks'), q('skinScans'), q('medications'), q('plans')]);
    return [
      ...w.map(x => ({ id: x.id, at: x.date, kind: 'Weight', text: `${x.kg} kg`, dot: 'bg-indigo-500' })),
      ...v.map(x => ({ id: x.id, at: x.date, kind: 'Vaccination', text: x.name, dot: 'bg-sky-500' })),
      ...vv.map(x => ({ id: x.id, at: x.date, kind: 'Vet visit', text: `${x.reason} at ${x.clinic}`, dot: 'bg-violet-500' })),
      ...sc.map(x => ({ id: x.id, at: x.createdAt, kind: 'Symptom check', text: `${x.category}: ${x.urgency}`, dot: x.urgency === 'Emergency' ? 'bg-red-500' : 'bg-coral-500' })),
      ...sk.map(x => ({ id: x.id, at: x.createdAt, kind: 'Skin scan', text: `${x.label.replace(/_/g, ' ')}${x.urgency ? `: ${x.urgency}` : ''}`, dot: 'bg-coral-500' })),
      ...m.map(x => ({ id: x.id, at: x.start, kind: 'Medication started', text: `${x.name}, ${x.dose}`, dot: 'bg-amber-500' })),
      ...pl.map(x => ({ id: x.id, at: x.createdAt, kind: 'Nutrition plan', text: `${x.kcalPerDay} kcal a day`, dot: 'bg-green-500' })),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25);
  }, [pet.id]);

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center gap-2 mb-4"><ClockIcon className="w-5 h-5 text-coral-500" /><h2 className="font-bold text-slate-900">Health timeline</h2></div>
      {items === undefined ? <div className="space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
        : items.length === 0 ? <p className="text-sm text-slate-500">Weights, vaccinations, vet visits, scans and symptom checks for {pet.name} will line up here.</p>
        : (
          <ol className="relative border-l-2 border-slate-200 ml-2 space-y-4">
            {items.map((it, i) => (
              <li key={it.id} className="pl-5 relative animate-rise" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
                <span className={`absolute -left-[7px] top-1.5 w-3 h-3 rounded-full ring-4 ring-surface ${it.dot}`} aria-hidden="true" />
                <p className="text-sm text-slate-800"><span className="font-semibold">{it.kind}</span>: {it.text}</p>
                <p className="text-xs text-slate-500 mt-0.5">{new Date(it.at.length === 10 ? it.at + 'T00:00:00' : it.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
              </li>
            ))}
          </ol>
        )}
    </Card>
  );
};

// ---------- your data: backup, restore, delete ----------

const DataCard: React.FC<{ pet: Pet | null; navigate: (v: View) => void }> = ({ pet, navigate }) => {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ raw: unknown; result: ImportPreview; name: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirm, setConfirm] = useState<'pet' | 'all' | null>(null);
  const [lastConfirm, setLastConfirm] = useState<'pet' | 'all'>('pet');

  const doExport = async () => {
    const b = await exportBackup();
    download(`petguide-backup-${b.exportedAt.slice(0, 10)}.json`, JSON.stringify(b, null, 1), 'application/json');
    toast({ title: 'Backup downloaded', detail: 'It includes every pet, record and photo on this device.', tone: 'success' });
  };
  const pick = async (f?: File) => {
    if (!f) return;
    if (fileRef.current) fileRef.current.value = '';
    let raw: unknown;
    try { raw = JSON.parse(await f.text()); } catch { return toast({ title: "That file isn't valid JSON", tone: 'warning' }); }
    setPreview({ raw, result: await importBackup(raw), name: f.name });
    setPreviewOpen(true);
  };
  const doImport = async () => {
    if (!preview) return;
    const r = await importBackup(preview.raw, { dryRun: false });
    setPreviewOpen(false);
    toast(r.ok ? { title: 'Backup restored', tone: 'success' } : { title: 'Restore failed', detail: r.errors[0], tone: 'warning' });
  };
  const ask = (c: 'pet' | 'all') => { setConfirm(c); setLastConfirm(c); };
  const doDelete = async () => {
    const which = confirm;
    setConfirm(null);
    if (which === 'pet' && pet) {
      const snap: Snapshot = await deletePet(pet.id);
      toast({ title: `Deleted ${pet.name}`, action: { label: 'Undo', onClick: async () => { await restore(snap); await setSetting('currentPetId', pet.id); } } });
    }
    if (which === 'all') {
      const b = await exportBackup();
      await deleteAllData(localStorage);
      toast({ title: 'All data deleted', action: { label: 'Undo', onClick: () => { importBackup(b, { dryRun: false }); } } });
      navigate('pet_profile');
    }
  };
  const counts = Object.entries(preview?.result.counts ?? {}) as [string, { add: number; replace: number } | undefined][];
  const total = counts.reduce((n, [, c]) => n + (c?.add ?? 0) + (c?.replace ?? 0), 0);

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-bold text-slate-900">Your data</h2>
      <p className="text-sm text-slate-500 mt-1">Everything is stored only in this browser. Download a backup to move it to another device or keep it safe.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button tone="secondary" onClick={doExport}><DownloadIcon className="w-5 h-5" />Download backup</Button>
        <Button tone="secondary" onClick={() => fileRef.current?.click()}><UploadIcon className="w-5 h-5" />Restore from backup</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={e => pick(e.target.files?.[0])} aria-label="Backup file" />
      </div>
      <div className="mt-5 pt-5 border-t border-slate-200 flex flex-wrap gap-2">
        {pet && <Button tone="ghost" className="text-red-700 hover:bg-red-50 hover:text-red-800" onClick={() => ask('pet')}><TrashIcon className="w-5 h-5" />Delete {pet.name}</Button>}
        <Button tone="ghost" className="text-red-700 hover:bg-red-50 hover:text-red-800" onClick={() => ask('all')}>Delete all my data</Button>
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
      <ConfirmDialog open={!!confirm} onCancel={() => setConfirm(null)} onConfirm={doDelete}
        title={lastConfirm === 'pet' ? `Delete ${pet?.name ?? 'this pet'}?` : 'Delete all your data?'}
        confirmLabel={lastConfirm === 'pet' ? 'Delete pet' : 'Delete everything'}
        body={lastConfirm === 'pet'
          ? `This removes ${pet?.name}'s profile and every weight, medication, vaccination, visit, reminder, scan and plan that belongs to them. You can undo for a few seconds.`
          : 'This removes every pet, record, saved label and setting from this browser. Download a backup first if you might want it back. You can undo for a few seconds.'} />
    </Card>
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

// ---------- screen ----------

export const PetProfile: React.FC<{ pet: Pet | null; now: Date; navigate: (v: View) => void }> = ({ pet, now, navigate }) => {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const age = ageOf(pet?.birthDate, now);

  if (!pet || adding) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-6">
        <PageHeader icon={<UserIcon />} title={pet ? 'Add another pet' : 'Add your pet'} subtitle="Fill this in by hand, or scan a photo to recognise the breed." />
        <Card className="p-5 sm:p-6">
          <PetForm onSaved={p => { setSetting('currentPetId', p.id); setAdding(false); navigate('dashboard'); }} onCancel={pet ? () => setAdding(false) : undefined} />
        </Card>
        <div className="grid sm:grid-cols-2 gap-4">
          <button onClick={() => navigate('analyzer')} className="text-left rounded-3xl bg-surface border border-slate-200 shadow-soft p-5 hover:shadow-lift hover:-translate-y-0.5 transition">
            <CameraIcon className="w-6 h-6 text-indigo-600" />
            <p className="mt-3 font-semibold text-slate-900">Scan a photo instead</p>
            <p className="text-sm text-slate-500 mt-1">The on-device model suggests the breed.</p>
          </button>
          {!pet && (
            <button onClick={async () => { await loadSamplePet(); toast({ title: 'Sample pet loaded', detail: 'Biscuit is made-up data. Delete it from the profile when you are done.' }); navigate('dashboard'); }}
              className="text-left rounded-3xl border-2 border-dashed border-slate-300 p-5 hover:border-indigo-400 transition">
              <span className="inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">Sample data</span>
              <p className="mt-3 font-semibold text-slate-900">Load a sample pet</p>
              <p className="text-sm text-slate-500 mt-1">A made-up beagle with a few weights, a vaccination and a reminder, to look around.</p>
            </button>
          )}
        </div>
        {!pet && <DataCard pet={null} navigate={navigate} />}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <header className="flex flex-wrap items-center gap-4 mb-6">
        <PetAvatar pet={pet} size="w-16 h-16 text-2xl" />
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 truncate">{pet.name}</h1>
          <p className="text-slate-500">{[pet.breed, age && `${age.text} old`, pet.lifespan && `typical lifespan ${pet.lifespan}`].filter(Boolean).join(', ')}</p>
        </div>
        <Button tone="secondary" className="hidden sm:inline-flex" onClick={() => setAdding(true)}><PlusIcon className="w-4 h-4" />Add a pet</Button>
      </header>
      <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] gap-5 items-start">
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <h2 className="font-bold text-slate-900 mb-4">Details</h2>
            <PetForm key={pet.id} pet={pet} onSaved={() => {}} />
          </Card>
          <DataCard pet={pet} navigate={navigate} />
        </div>
        <div className="space-y-5 order-first lg:order-none">
          <WeightCard pet={pet} />
          <Timeline pet={pet} />
        </div>
      </div>
    </div>
  );
};

