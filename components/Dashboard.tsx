import React from 'react';
import { Pet, FeatureView } from '../types';
import { NAV, PetAvatar } from './Shell';
import { FirstAidIcon, StethoscopeIcon } from './icons/FeatureIcons';
import { ClockIcon, ScaleIcon } from './icons/ShellIcons';
import { CameraIcon } from './icons/ActionIcons';
import { load, HistoryItem } from '../lib/store';

interface DashboardProps {
  pet: Pet;
  onSelectFeature: (view: FeatureView) => void;
  onBreedScan: () => void;
  /** Slot for the alerts/reminders engine; an empty state shows until it provides content. */
  today?: React.ReactNode;
}

// Profile completeness drives the ring: honest, and it points at what to add next.
const profileChecks = (pet: Pet) => [
  { label: 'Name', done: !!pet.name },
  { label: 'Breed', done: !!pet.breed },
  { label: 'Species', done: !!pet.species && pet.species !== 'other' },
  { label: 'Weight', done: false },
  { label: 'Birthday', done: false },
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

const timeAgo = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString();
};

export const Dashboard: React.FC<DashboardProps> = ({ pet, onSelectFeature, onBreedScan, today }) => {
  const checks = profileChecks(pet);
  const complete = checks.filter(c => c.done).length / checks.length;
  const missing = checks.filter(c => !c.done).map(c => c.label.toLowerCase());
  const history = load<HistoryItem[]>('history', []).slice(0, 6);

  const quick = [
    { label: 'Scan skin', icon: <FirstAidIcon />, onClick: () => onSelectFeature('wound_scanner') },
    { label: 'Check symptoms', icon: <StethoscopeIcon />, onClick: () => onSelectFeature('checker') },
    { label: 'Log weight', icon: <ScaleIcon />, onClick: () => onSelectFeature('nutrition') },
    { label: 'Breed scan', icon: <CameraIcon />, onClick: onBreedScan },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-8">
      {/* Pet hero */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-700 via-indigo-800 to-indigo-950 text-white shadow-lift">
        <div className="absolute -right-16 -top-20 w-72 h-72 rounded-full bg-coral-500/25 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col md:flex-row md:items-center gap-6 p-6 sm:p-8">
          <div className="flex items-center gap-5 flex-1 min-w-0">
            <PetAvatar pet={pet} size="w-20 h-20 text-3xl ring-4 ring-white/20" />
            <div className="min-w-0">
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight truncate">{pet.name}</h1>
              <div className="mt-2 flex flex-wrap gap-2 text-sm">
                <span className="px-3 py-1 rounded-full bg-white/10">{pet.breed}</span>
                {pet.species && pet.species !== 'other' && <span className="px-3 py-1 rounded-full bg-white/10 capitalize">{pet.species}</span>}
              </div>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-4 md:gap-6 text-sm">
            <div><dt className="text-indigo-200">Lifespan</dt><dd className="font-semibold mt-0.5">{pet.age}</dd></div>
            <div><dt className="text-indigo-200">Weight</dt><dd className="font-semibold mt-0.5 text-indigo-100/80">Not logged</dd></div>
            <div><dt className="text-indigo-200">Age</dt><dd className="font-semibold mt-0.5 text-indigo-100/80">Add birthday</dd></div>
          </dl>
          <div className="flex items-center gap-3 md:pl-6 md:border-l md:border-white/15">
            <div className="relative shrink-0">
              <Ring value={complete} />
              <span className="absolute inset-0 grid place-items-center text-lg font-bold">{Math.round(complete * 100)}%</span>
            </div>
            <div className="text-sm max-w-[12rem]">
              <p className="font-semibold">Profile</p>
              <p className="text-indigo-100">{missing.length ? <>Add {missing.join(' and ')} for more tailored advice.</> : 'Everything is filled in.'}</p>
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
          {today ?? (
            <div className="mt-3">
              <p className="font-medium text-slate-800">Nothing due today.</p>
              <p className="text-sm text-slate-500 mt-1">Medications, vaccinations and reminders for {pet.name} will show up here.</p>
            </div>
          )}
        </section>
        <section className="grid grid-cols-4 gap-2 sm:gap-3" aria-label="Quick actions">
          {quick.map(q => (
            <button key={q.label} onClick={q.onClick}
              className="group rounded-3xl bg-surface border border-slate-200 shadow-soft p-3 sm:p-4 flex flex-col items-center sm:items-start justify-between gap-2 sm:gap-6 sm:min-h-[7.5rem] text-center sm:text-left hover:-translate-y-0.5 hover:shadow-lift transition duration-200">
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
          <section key={g.name} className={`animate-rise ${gi === 0 ? 'lg:col-span-2' : ''}`} style={{ animationDelay: `${gi * 40}ms` }} aria-labelledby={`g-${g.name}`}>
            <h2 id={`g-${g.name}`} className="text-lg font-bold text-slate-900 mb-3">{g.name}</h2>
            <div className={`grid gap-3 ${gi === 0 ? 'sm:grid-cols-2 lg:grid-cols-3' : g.items.length > 1 ? 'sm:grid-cols-2' : ''}`}>
              {g.items.map(i => (
                <button key={i.view} onClick={() => onSelectFeature(i.view)}
                  className="group h-full flex items-start gap-4 rounded-3xl bg-surface border border-slate-200 shadow-soft p-5 text-left hover:-translate-y-0.5 hover:shadow-lift hover:border-slate-300 transition duration-200">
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
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">No activity yet. Scans, symptom checks and plans you make will be listed here.</p>
          ) : (
            <ol className="relative border-l-2 border-slate-200 ml-2 space-y-4">
              {history.map((h, i) => (
                <li key={i} className="pl-5 relative">
                  <span className="absolute -left-[7px] top-1.5 w-3 h-3 rounded-full bg-indigo-500 ring-4 ring-surface" aria-hidden="true" />
                  <p className="text-sm text-slate-800"><span className="font-semibold">{h.kind}</span>: {h.summary}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{timeAgo(h.ts)}</p>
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
