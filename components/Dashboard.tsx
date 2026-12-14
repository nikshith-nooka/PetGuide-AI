// Home: the current pet's ID tag, every pet, today's care, the week ahead, care tips from the profile,
// activity and recent updates, plus quick actions. Everything is read live from the local database.
import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pet, FeatureView } from '../types';
import { PetAvatar, AlertRow } from './Shell';
import { FirstAidIcon, StethoscopeIcon, VetIcon } from './icons/FeatureIcons';
import { ClockIcon, ScaleIcon, PlusIcon, ClipboardIcon, CalendarIcon, ChevronRightIcon, HeartIcon, CheckIcon } from './icons/ShellIcons';
import { Skeleton, CountUp, Card, EmptyState } from './ui';
import { db } from '../lib/db';
import { ageOf } from '../lib/schema';
import { careTips, type CareFacts } from '../lib/personalize';
import { needLabel } from '../lib/onboarding';
import type { Alert } from '../lib/alerts';

const DAY = 86_400_000;

export const timeAgo = (iso: string, now = new Date()) => {
  const m = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

const fmtDay = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** The facts care tips need, read live for one pet. */
export function useCareFacts(pet: Pet, now: Date): CareFacts | undefined {
  return useLiveQuery(async () => {
    const [latest, vets, vaccinations, medications] = await Promise.all([
      db.t('weights').where('[petId+date]').between([pet.id, ''], [pet.id, '￿']).last(),
      db.t('vets').filter(v => !v.petId || v.petId === pet.id).count(),
      db.t('vaccinations').where('petId').equals(pet.id).count(),
      db.t('medications').where('petId').equals(pet.id).count(),
    ]);
    return {
      hasWeight: !!latest,
      daysSinceWeight: latest ? Math.floor((now.getTime() - new Date(`${latest.date}T00:00:00`).getTime()) / DAY) : undefined,
      hasVet: vets > 0, vaccinations, medications,
    };
  }, [pet.id, now.toDateString()]);
}

export interface HistoryItem { id: string; at: string; kind: string; text: string; dot: string; petId?: string }

/** Care history from the records themselves (plus profile events), newest first. petId null = every pet. */
export function useCareHistory(petId: string | null, limit = 25): HistoryItem[] | undefined {
  return useLiveQuery(async () => {
    const q = <T extends 'weights' | 'vaccinations' | 'vetVisits' | 'symptomChecks' | 'skinScans' | 'medications' | 'plans' | 'meals' | 'reminders' | 'activity'>(t: T) =>
      (petId ? db.t(t).where('petId').equals(petId) : db.t(t).toCollection()).toArray();
    const [w, v, vv, sc, sk, m, pl, ml, rm, ac] = await Promise.all([q('weights'), q('vaccinations'), q('vetVisits'), q('symptomChecks'), q('skinScans'), q('medications'), q('plans'), q('meals'), q('reminders'), q('activity')]);
    const items: HistoryItem[] = [
      ...w.map(x => ({ id: x.id, petId: x.petId, at: x.date, kind: 'Weight', text: `${x.kg} kg`, dot: 'bg-brand-500' })),
      ...v.map(x => ({ id: x.id, petId: x.petId, at: x.date, kind: 'Vaccination', text: x.name, dot: 'bg-sky-500' })),
      ...vv.map(x => ({ id: x.id, petId: x.petId, at: x.date, kind: 'Vet visit', text: `${x.reason} at ${x.clinic}`, dot: 'bg-violet-500' })),
      ...sc.map(x => ({ id: x.id, petId: x.petId, at: x.createdAt, kind: 'Symptom check', text: `${x.category}: ${x.urgency}`, dot: x.urgency === 'Emergency' ? 'bg-red-500' : 'bg-peach-500' })),
      ...sk.map(x => ({ id: x.id, petId: x.petId, at: x.createdAt, kind: 'Skin scan', text: `${x.label.replace(/_/g, ' ')}${x.urgency ? `: ${x.urgency}` : ''}`, dot: 'bg-peach-500' })),
      ...m.map(x => ({ id: x.id, petId: x.petId, at: x.start, kind: 'Medicine started', text: `${x.name}, ${x.dose}`, dot: 'bg-amber-500' })),
      ...pl.map(x => ({ id: x.id, petId: x.petId, at: x.createdAt, kind: 'Nutrition plan', text: `${x.kcalPerDay} kcal a day`, dot: 'bg-green-500' })),
      ...ml.map(x => ({ id: x.id, petId: x.petId, at: x.date, kind: 'Meal', text: x.food, dot: 'bg-green-500' })),
      ...rm.filter(x => x.done).map(x => ({ id: x.id, petId: x.petId, at: x.updatedAt, kind: 'Done', text: x.title, dot: 'bg-slate-400' })),
      ...ac.filter(x => x.kind === 'Profile').map(x => ({ id: x.id, petId: x.petId, at: x.createdAt, kind: 'Profile', text: x.summary, dot: 'bg-peach-400' })),
    ];
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  }, [petId, limit]);
}

const when = (at: string, now: Date) => (at.length === 10 ? fmtDay(at) : timeAgo(at, now));

/** Recommendations from lib/personalize: shared by home and the pet profile. */
export const CareTips: React.FC<{ pet: Pet; now: Date; onOpen: (v: FeatureView) => void; max?: number; hide?: string[] }> = ({ pet, now, onOpen, max = 3, hide = [] }) => {
  const facts = useCareFacts(pet, now);
  if (!facts) return <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>;
  const tips = careTips(pet, facts, now, max + hide.length).filter(t => !hide.includes(t.id)).slice(0, max);
  if (!tips.length) return <p className="text-sm text-slate-600">You're on top of {pet.name}'s routine. New tips appear as records change.</p>;
  return (
    <ul className="space-y-2.5">
      {tips.map(t => (
        <li key={t.id}>
          <button onClick={() => onOpen(t.view)} className="press group w-full text-left rounded-2xl bg-raised hover:bg-slate-100 p-4 flex items-start gap-3">
            <span className="flex-1 min-w-0">
              <span className="block font-semibold text-slate-900">{t.title}</span>
              <span className="block text-sm text-slate-600 mt-0.5">{t.body}</span>
              <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">{t.action}<ChevronRightIcon className="w-4 h-4 transition-transform group-hover:translate-x-0.5" /></span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};

const Section: React.FC<{ id: string; title: string; icon: React.ReactElement<{ className?: string }>; action?: React.ReactNode; className?: string; children: React.ReactNode }> =
  ({ id, title, icon, action, className = '', children }) => (
    <Card className={`p-5 sm:p-6 ${className}`} aria-labelledby={id} role="region">
      <div className="flex items-center gap-2.5 mb-4">
        <span className="text-peach-600">{React.cloneElement(icon, { className: 'w-5 h-5' })}</span>
        <h2 id={id} className="font-display text-lg font-semibold text-slate-900 flex-1">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );

const linkBtn = 'press h-9 px-3 -mr-2 rounded-full text-sm font-semibold text-brand-700 hover:bg-brand-50';

interface DashboardProps {
  pet: Pet;
  pets: Pet[];
  now: Date;
  alerts: Alert[];
  onResolve: (a: Alert) => void;
  onSelectFeature: (view: FeatureView) => void;
  onSelectPet: (id: string) => void;
  onAddPet: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ pet, pets, now, alerts, onResolve, onSelectFeature, onSelectPet, onAddPet }) => {
  const weights = useLiveQuery(() => db.t('weights').where('[petId+date]').between([pet.id, ''], [pet.id, '￿']).toArray(), [pet.id]);
  const open = useLiveQuery(() => db.t('reminders').where('petId').equals(pet.id).filter(r => !r.done).toArray(), [pet.id]);
  const vax = useLiveQuery(() => db.t('vaccinations').where('petId').equals(pet.id).toArray(), [pet.id]);
  const history = useCareHistory(pet.id, 40);
  const updates = useCareHistory(null, 6);

  const latest = weights?.[weights.length - 1];
  const prev = weights?.[weights.length - 2];
  const age = ageOf(pet.birthDate, now);
  const nowIso = now.toISOString();
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
  const weekOut = new Date(now.getTime() + 7 * DAY).toISOString();
  const laterToday = (open ?? []).filter(r => r.dueAt > nowIso && r.dueAt < endOfDay).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const upcoming = [
    ...(open ?? []).filter(r => r.dueAt >= endOfDay && r.dueAt < weekOut).map(r => ({ id: r.id, at: r.dueAt, title: r.title, kind: r.type === 'vet' ? 'Appointment' : 'Reminder' })),
    ...(vax ?? []).filter(v => v.nextDue && v.nextDue >= nowIso.slice(0, 10) && v.nextDue <= new Date(now.getTime() + 30 * DAY).toISOString().slice(0, 10)).map(v => ({ id: v.id, at: v.nextDue!, title: `${v.name} vaccination due`, kind: 'Vaccination' })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const weekAgo = new Date(now.getTime() - 7 * DAY).toISOString().slice(0, 10);
  const doneThisWeek = (history ?? []).filter(h => h.at >= weekAgo).length;
  const petName = (id?: string) => pets.find(p => p.id === id)?.name;

  const checks = [['photo', !!pet.photo], ['birthday', !!pet.birthDate], ['weight', !!latest], ['breed', !!pet.breed && pet.breed !== 'Mixed or unknown breed']] as const;
  const missing = checks.filter(([, ok]) => !ok).map(([k]) => k);

  const quick = [
    { label: 'Log weight', icon: <ScaleIcon />, view: 'pet_profile' as const },
    { label: 'Add reminder', icon: <ClockIcon />, view: 'reminders' as const },
    { label: 'Health record', icon: <ClipboardIcon />, view: 'health_log' as const },
    { label: 'Check symptoms', icon: <StethoscopeIcon />, view: 'checker' as const },
    { label: 'Scan skin', icon: <FirstAidIcon />, view: 'wound_scanner' as const },
    { label: 'Vets', icon: <VetIcon />, view: 'vet_finder' as const },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-6">
      {/* The pet's ID tag */}
      <section aria-label={`${pet.name}'s tag`} className="relative overflow-hidden rounded-[1.75rem] bg-peach-100 dark:bg-peach-50 border border-peach-200">
        <span className="absolute left-5 top-5 w-4 h-4 rounded-full bg-canvas ring-[5px] ring-peach-200" aria-hidden="true" />
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-5 p-6 pt-12 sm:p-8 sm:pl-14">
          <button onClick={() => onSelectFeature('pet_profile')} aria-label={`Open ${pet.name}'s profile`} className="press self-start rounded-full">
            <PetAvatar pet={pet} size="w-24 h-24 sm:w-28 sm:h-28 text-4xl ring-4 ring-surface" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[-0.03em] text-slate-900 truncate">{pet.name}</h1>
            <p className="mt-1 text-slate-700">{pet.breed}{pet.species !== 'other' ? `, ${pet.species}` : ''}</p>
            {!!pet.needs?.length && (
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Care needs">
                {pet.needs.map(n => <li key={n} className="px-2.5 py-1 rounded-full bg-surface/80 text-xs font-semibold text-slate-700">{needLabel(n)}</li>)}
              </ul>
            )}
          </div>
          <dl className="grid grid-cols-3 gap-2 sm:w-[22rem] shrink-0">
            {[
              ['Age', age ? age.text : null, 'Add birthday'],
              ['Weight', latest ? <span className="tabular-nums"><CountUp value={latest.kg} decimals={1} /> kg</span> : null, 'Not logged'],
              ['Lifespan', pet.lifespan ?? null, 'Unknown'],
            ].map(([k, v, empty]) => (
              <div key={k as string} className="rounded-2xl bg-surface/80 px-3 py-2.5">
                <dt className="text-xs font-semibold text-slate-600">{k}</dt>
                <dd className={`mt-0.5 font-display font-semibold leading-tight ${v ? 'text-slate-900' : 'text-slate-500 text-sm'}`}>{v ?? empty}</dd>
              </div>
            ))}
          </dl>
        </div>
        {missing.length > 0 && (
          <button onClick={() => onSelectFeature('pet_profile')} className="w-full text-left px-6 sm:pl-14 py-3 bg-peach-200/60 dark:bg-peach-100 text-sm text-slate-800 hover:bg-peach-200 flex items-center gap-2">
            <span className="flex-1">Add {pet.name}'s {missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} for advice that fits better.</span>
            <ChevronRightIcon className="w-4 h-4" />
          </button>
        )}
      </section>

      {/* My pets */}
      <section aria-labelledby="pets-h">
        <h2 id="pets-h" className="sr-only">My pets</h2>
        <ul className="flex gap-3 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 pb-1 snap-x">
          {pets.map(p => {
            const current = p.id === pet.id;
            const a = ageOf(p.birthDate, now);
            return (
              <li key={p.id} className="snap-start shrink-0">
                <button onClick={() => onSelectPet(p.id)} aria-pressed={current}
                  className={`press flex items-center gap-3 rounded-2xl border p-2.5 pr-4 text-left ${current ? 'border-brand-600 bg-surface ring-2 ring-brand-600/20' : 'border-slate-200 bg-surface hover:border-slate-300'}`}>
                  <PetAvatar pet={p} size="w-11 h-11 text-base" />
                  <span>
                    <span className="block font-semibold text-slate-900 max-w-[9rem] truncate">{p.name}</span>
                    <span className="block text-xs text-slate-600 max-w-[9rem] truncate">{a ? a.text : p.breed}</span>
                  </span>
                  {current && <CheckIcon className="w-4 h-4 text-brand-600" />}
                </button>
              </li>
            );
          })}
          <li className="snap-start shrink-0">
            <button onClick={onAddPet} className="press h-full min-h-[4rem] flex items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:border-brand-400 hover:text-brand-700">
              <PlusIcon className="w-5 h-5" />Add a pet
            </button>
          </li>
        </ul>
      </section>

      {/* Quick actions */}
      <section aria-labelledby="quick-h">
        <h2 id="quick-h" className="sr-only">Quick actions</h2>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3">
          {quick.map(q => (
            <button key={q.label} onClick={() => onSelectFeature(q.view)}
              className="press group rounded-2xl bg-surface border border-slate-200 p-3 flex flex-col items-center gap-2 text-center hover:border-slate-300">
              <span className="w-11 h-11 rounded-full bg-brand-50 text-brand-700 grid place-items-center group-hover:bg-brand-100">{React.cloneElement(q.icon, { className: 'w-5 h-5' })}</span>
              <span className="text-xs sm:text-sm font-semibold text-slate-800 leading-tight">{q.label}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-5 items-start">
        <div className="space-y-5">
          <Section id="today-h" title="Today's care" icon={<HeartIcon />} action={<button className={linkBtn} onClick={() => onSelectFeature('reminders')}>Reminders</button>}>
            {open === undefined ? <Skeleton className="h-16" /> : alerts.length === 0 && laterToday.length === 0 ? (
              <p className="text-sm text-slate-600">Nothing due today for {pet.name}. Medicines, vaccinations and reminders show up here when they're due.</p>
            ) : (
              <>
                {alerts.length > 0 && <ul className="divide-y divide-slate-200">{alerts.slice(0, 4).map(a => <AlertRow key={a.id} alert={a} onOpen={onSelectFeature} onResolve={onResolve} />)}</ul>}
                {laterToday.length > 0 && (
                  <ul className={`space-y-2 ${alerts.length ? 'mt-4 pt-4 border-t border-slate-200' : ''}`} aria-label="Later today">
                    {laterToday.map(r => (
                      <li key={r.id} className="flex items-center gap-3 text-sm">
                        <span className="tabular-nums font-semibold text-slate-900 w-12">{new Date(r.dueAt).toTimeString().slice(0, 5)}</span>
                        <span className="text-slate-700 truncate">{r.title}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </Section>

          <Section id="tips-h" title="Care recommendations" icon={<StethoscopeIcon />}>
            <CareTips pet={pet} now={now} onOpen={onSelectFeature} />
            <p className="mt-4 text-xs text-slate-500">General care routines based on {pet.name}'s profile, not a diagnosis. If you're worried, call your vet.</p>
          </Section>

          <Section id="updates-h" title="Recent updates" icon={<ClipboardIcon />} action={<button className={linkBtn} onClick={() => onSelectFeature('notifications')}>See all</button>}>
            {updates === undefined ? <div className="space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
              : updates.length === 0 ? <p className="text-sm text-slate-600">Records you add, scans and plans for all your pets will be listed here.</p>
              : (
                <ol className="space-y-3">
                  {updates.map(h => (
                    <li key={h.id} className="flex items-start gap-3">
                      <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${h.dot}`} aria-hidden="true" />
                      <p className="flex-1 text-sm text-slate-800">
                        <span className="font-semibold">{h.kind}</span>: {h.text}
                        {pets.length > 1 && petName(h.petId) && <span className="text-slate-500"> ({petName(h.petId)})</span>}
                      </p>
                      <span className="text-xs text-slate-500 shrink-0">{when(h.at, now)}</span>
                    </li>
                  ))}
                </ol>
              )}
          </Section>
        </div>

        <div className="space-y-5">
          <Section id="upcoming-h" title="Coming up" icon={<CalendarIcon />}>
            {open === undefined || vax === undefined ? <Skeleton className="h-16" /> : upcoming.length === 0 ? (
              <EmptyState icon={<CalendarIcon />} title="A quiet week ahead" action={<button className="press h-10 px-4 rounded-full text-sm font-semibold bg-raised border border-slate-200 text-slate-800 hover:bg-slate-200" onClick={() => onSelectFeature('reminders')}>Add a reminder</button>}>
                Reminders and appointments in the next 7 days, and vaccinations due within a month.
              </EmptyState>
            ) : (
              <ul className="space-y-2">
                {upcoming.slice(0, 6).map(u => (
                  <li key={u.id} className="flex items-center gap-3 rounded-2xl bg-raised px-4 py-3">
                    <span className="w-14 shrink-0 text-xs font-semibold text-slate-600 leading-tight">{fmtDay(u.at)}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-slate-900 truncate">{u.title}</span>
                      <span className="block text-xs text-slate-600">{u.kind}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section id="activity-h" title={`${pet.name}'s activity`} icon={<ScaleIcon />}>
            {weights === undefined || history === undefined ? <Skeleton className="h-24" /> : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-raised px-4 py-3">
                    <p className="text-xs font-semibold text-slate-600">Latest weight</p>
                    <p className="font-display text-xl font-semibold text-slate-900 tabular-nums">{latest ? `${latest.kg} kg` : 'None yet'}</p>
                    {latest && prev && <p className="text-xs text-slate-600">{latest.kg >= prev.kg ? '+' : ''}{(latest.kg - prev.kg).toFixed(1)} kg since {fmtDay(prev.date)}</p>}
                  </div>
                  <div className="rounded-2xl bg-raised px-4 py-3">
                    <p className="text-xs font-semibold text-slate-600">Logged this week</p>
                    <p className="font-display text-xl font-semibold text-slate-900 tabular-nums">{doneThisWeek}</p>
                    <p className="text-xs text-slate-600">records and checks</p>
                  </div>
                </div>
                {history.length > 0 ? (
                  <ol className="relative border-l-2 border-slate-200 ml-1.5 space-y-3">
                    {history.slice(0, 4).map(h => (
                      <li key={h.id} className="pl-4 relative">
                        <span className={`absolute -left-[6px] top-1.5 w-2.5 h-2.5 rounded-full ring-4 ring-surface ${h.dot}`} aria-hidden="true" />
                        <p className="text-sm text-slate-800"><span className="font-semibold">{h.kind}</span>: {h.text}</p>
                        <p className="text-xs text-slate-500">{when(h.at, now)}</p>
                      </li>
                    ))}
                  </ol>
                ) : <p className="text-sm text-slate-600">Weigh-ins, records, scans and checks for {pet.name} build up a history here.</p>}
                <button className={`${linkBtn} -ml-3`} onClick={() => onSelectFeature('pet_profile')}>Full care history</button>
              </div>
            )}
          </Section>
        </div>
      </div>

      <p className="text-xs text-slate-500 text-center pb-2 max-w-xl mx-auto">
        PetGuide runs on your device and gives general information only. It can't diagnose. For anything worrying, or if {pet.name} seems unwell, contact a vet.
      </p>
    </div>
  );
};
