import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pet, FeatureView } from '../types';
import { NAV, PetAvatar, AlertRow } from './Shell';
import { FirstAidIcon, StethoscopeIcon } from './icons/FeatureIcons';
import { ClockIcon, ScaleIcon } from './icons/ShellIcons';
import { CameraIcon } from './icons/ActionIcons';
import { Skeleton, CountUp } from './ui';
import { db } from '../lib/db';
import { ageOf } from '../lib/schema';
import type { Alert } from '../lib/alerts';

interface DashboardProps {
  pet: Pet;
  now: Date;
  alerts: Alert[];
  onResolve: (a: Alert) => void;
  onSelectFeature: (view: FeatureView) => void;
  onBreedScan: () => void;
}

// Profile completeness drives the ring: honest, and it points at what to add next.
const profileChecks = (pet: Pet, hasWeight: boolean) => [
  { label: 'Breed', done: !!pet.breed },
  { label: 'Species', done: !!pet.species && pet.species !== 'other' },
  { label: 'Weight', done: hasWeight },
  { label: 'Birthday', done: !!pet.birthDate },
  { label: 'Photo', done: !!pet.photo },
];

const Ring: React.FC<{ value: number }> = ({ value }) => {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 80 80" className="w-24 h-24 -rotate-90" aria-hidden="true">
      <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeWidth="7" className="text-white/15" />
      <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round"
        className="text-coral-400 transition-[stroke-dashoffset] duration-700 ease-out"
        strokeDasharray={c} strokeDashoffset={c * (1 - value)} />
    </svg>
  );
};

export const timeAgo = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString();
};

export const Dashboard: React.FC<DashboardProps> = ({ pet, now, alerts, onResolve, onSelectFeature, onBreedScan }) => {
  const latest = useLiveQuery(() => db.t('weights').where('[petId+date]').between([pet.id, ''], [pet.id, '￿']).last(), [pet.id]);
  const history = useLiveQuery(() => db.t('activity').where('petId').equals(pet.id).reverse().sortBy('createdAt').then(r => r.slice(0, 6)), [pet.id]);
  const open = useLiveQuery(() => db.t('reminders').where('petId').equals(pet.id).filter(r => !r.done).toArray(), [pet.id]);
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
  const laterToday = (open ?? []).filter(r => r.dueAt > now.toISOString() && r.dueAt < endOfDay).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const age = ageOf(pet.birthDate, now);
  const checks = profileChecks(pet, !!latest);
  const complete = checks.filter(c => c.done).length / checks.length;
  const missing = checks.filter(c => !c.done).map(c => c.label.toLowerCase());

  const quick = [
    { label: 'Scan skin', icon: <FirstAidIcon />, onClick: () => onSelectFeature('wound_scanner') },
    { label: 'Check symptoms', icon: <StethoscopeIcon />, onClick: () => onSelectFeature('checker') },
    { label: 'Log weight', icon: <ScaleIcon />, onClick: () => onSelectFeature('pet_profile') },
    { label: 'Breed scan', icon: <CameraIcon />, onClick: onBreedScan },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-8">
      {/* Pet hero */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-700 via-indigo-800 to-indigo-950 text-white shadow-lift">
        <div className="absolute -right-16 -top-20 w-72 h-72 rounded-full bg-coral-500/25 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col md:flex-row md:items-center gap-6 p-6 sm:p-8">
          <div className="flex items-center gap-5 flex-1 min-w-0">
            <button onClick={() => onSelectFeature('pet_profile')} aria-label={`Edit ${pet.name}'s profile`} className="rounded-full transition hover:scale-105">
              <PetAvatar pet={pet} size="w-20 h-20 text-3xl ring-4 ring-white/20" />
            </button>
            <div className="min-w-0">
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight truncate">{pet.name}</h1>
              <div className="mt-2 flex flex-wrap gap-2 text-sm">
                <span className="px-3 py-1 rounded-full bg-white/10">{pet.breed}</span>
                {pet.species && pet.species !== 'other' && <span className="px-3 py-1 rounded-full bg-white/10 capitalize">{pet.species}</span>}
              </div>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-4 md:gap-6 text-sm">
            <div><dt className="text-indigo-200">Lifespan</dt><dd className="font-semibold mt-0.5">{pet.lifespan ?? 'Unknown'}</dd></div>
            <div><dt className="text-indigo-200">Weight</dt><dd className="font-semibold mt-0.5">
              {latest === undefined ? <span className="text-indigo-100/80">Not logged</span> : <span className="tabular-nums"><CountUp value={latest.kg} decimals={1} /> kg</span>}
            </dd></div>
            <div><dt className="text-indigo-200">Age</dt><dd className="font-semibold mt-0.5">{age ? age.text : <span className="text-indigo-100/80">Add birthday</span>}</dd></div>
          </dl>
          <div className="flex items-center gap-3 md:pl-6 md:border-l md:border-white/15">
            <div className="relative shrink-0">
              <Ring value={complete} />
              <span className="absolute inset-0 grid place-items-center text-lg font-bold"><CountUp value={Math.round(complete * 100)} />%</span>
            </div>
            <div className="text-sm max-w-[12rem]">
              <p className="font-semibold">Profile</p>
              <p className="text-indigo-100">{missing.length ? <>Add {missing.join(', ')} for more tailored advice.</> : 'Everything is filled in.'}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Today + quick actions */}
      <div className="grid lg:grid-cols-[1fr_1.4fr] gap-4">
        <section className="rounded-3xl bg-surface border border-slate-200 shadow-soft p-5" aria-labelledby="today-h">
          <div className="flex items-center gap-2">
            <ClockIcon className="w-5 h-5 text-coral-500" />
            <h2 id="today-h" className="font-bold text-slate-900">Today</h2>
          </div>
          {alerts.length > 0 && <ul className="mt-3 divide-y divide-slate-200">{alerts.slice(0, 4).map(a => <AlertRow key={a.id} alert={a} onOpen={onSelectFeature} onResolve={onResolve} />)}</ul>}
          {laterToday.length > 0 && (
            <ul className="mt-3 space-y-1.5" aria-label="Later today">
              {laterToday.map(r => (
                <li key={r.id} className="flex items-center gap-3 text-sm">
                  <span className="tabular-nums font-semibold text-slate-700 w-12">{new Date(r.dueAt).toTimeString().slice(0, 5)}</span>
                  <span className="text-slate-600 truncate">{r.title}</span>
                </li>
              ))}
            </ul>
          )}
          {alerts.length === 0 && laterToday.length === 0 && (
            <div className="mt-3">
              <p className="font-medium text-slate-800">Nothing due today.</p>
              <p className="text-sm text-slate-500 mt-1">Medications, vaccinations and reminders for {pet.name} show up here.</p>
              <button onClick={() => onSelectFeature('reminders')} className="mt-3 h-10 px-4 rounded-xl text-sm font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200">Add a reminder</button>
            </div>
          )}
        </section>
        <section className="grid grid-cols-4 lg:grid-cols-2 gap-2 sm:gap-3" aria-label="Quick actions">
          {quick.map(q => (
            <button key={q.label} onClick={q.onClick}
              className="group rounded-3xl bg-surface border border-slate-200 shadow-soft p-3 sm:p-4 flex flex-col items-center sm:items-start justify-between gap-2 sm:gap-6 sm:min-h-[7.5rem] text-center sm:text-left hover:-translate-y-0.5 hover:shadow-lift active:translate-y-0 active:scale-[.98] transition duration-200">
              <span className="w-11 h-11 rounded-2xl bg-coral-100 text-coral-700 grid place-items-center group-hover:bg-coral-500 group-hover:text-white transition-colors">
                {React.cloneElement(q.icon, { className: 'w-5 h-5' })}
              </span>
              <span className="text-xs sm:text-base font-semibold text-slate-800 leading-tight">{q.label}</span>
            </button>
          ))}
        </section>
      </div>

      {/* Features grouped by purpose */}
      <div className="grid lg:grid-cols-2 gap-x-4 gap-y-7">
        {NAV.map((g, gi) => (
          <section key={g.name} className={`animate-rise ${g.items.length > 2 ? 'lg:col-span-2' : ''}`} style={{ animationDelay: `${gi * 40}ms` }} aria-labelledby={`g-${gi}`}>
            <h2 id={`g-${gi}`} className="text-lg font-bold text-slate-900 mb-3">{g.name}</h2>
            <div className={`grid gap-3 ${g.items.length > 2 ? 'sm:grid-cols-2 lg:grid-cols-3' : g.items.length > 1 ? 'sm:grid-cols-2' : ''}`}>
              {g.items.map(i => (
                <button key={i.view} onClick={() => onSelectFeature(i.view)}
                  className="group h-full flex items-start gap-4 rounded-3xl bg-surface border border-slate-200 shadow-soft p-5 text-left hover:-translate-y-0.5 hover:shadow-lift hover:border-slate-300 active:translate-y-0 transition duration-200">
                  <span className={`w-12 h-12 shrink-0 rounded-2xl grid place-items-center ${g.tile}`}>{React.cloneElement(i.icon, { className: 'w-6 h-6' })}</span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-900">{i.label}</span>
                    <span className="block text-sm text-slate-500 mt-1 leading-relaxed">{i.blurb}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Recent activity */}
      <section aria-labelledby="activity-h">
        <h2 id="activity-h" className="text-lg font-bold text-slate-900 mb-3">Recent activity</h2>
        <div className="rounded-3xl bg-surface border border-slate-200 shadow-soft p-5">
          {history === undefined ? (
            <div className="space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-3/5" /></div>
          ) : history.length === 0 ? (
            <p className="text-sm text-slate-500">No activity yet. Scans, symptom checks and plans you make will be listed here.</p>
          ) : (
            <ol className="relative border-l-2 border-slate-200 ml-2 space-y-4">
              {history.map((h, i) => (
                <li key={h.id} className="pl-5 relative animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
                  <span className="absolute -left-[7px] top-1.5 w-3 h-3 rounded-full bg-indigo-500 ring-4 ring-surface" aria-hidden="true" />
                  <p className="text-sm text-slate-800"><span className="font-semibold">{h.kind}</span>: {h.summary}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{timeAgo(h.createdAt)}</p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <p className="text-xs text-slate-500 text-center pb-2">
        PetGuide runs offline on your device and is for information only. It is not a substitute for a licensed veterinarian.
      </p>
    </div>
  );
};
