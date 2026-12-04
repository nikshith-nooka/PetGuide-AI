import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pet } from '../types';
import { db } from '../lib/db';
import type { Alert } from '../lib/alerts';
import type { ReminderRec } from '../lib/schema';
import { PageHeader, Button } from './ui';
import { RecordSection, isoToLocal, localToIso } from './RecordSection';
import { AlertRow } from './Shell';
import { ClockIcon, BellIcon, CheckIcon } from './icons/ShellIcons';

const TYPES: [ReminderRec['type'], string][] = [['medication', 'Medication'], ['vaccination', 'Vaccination'], ['grooming', 'Grooming'], ['vet', 'Vet appointment'], ['other', 'Other']];
const REPEATS: [ReminderRec['repeat'], string][] = [['none', 'Does not repeat'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month']];
const label = (pairs: [string, string][], v: string) => pairs.find(p => p[0] === v)?.[1] ?? v;

const inAnHour = () => { const d = new Date(Date.now() + 3_600_000); d.setSeconds(0, 0); return isoToLocal(d.toISOString()); };

/** Browser notification permission, with an honest note about what it can do. */
const NotificationCard: React.FC = () => {
  const supported = typeof Notification !== 'undefined';
  const [perm, setPerm] = useState(supported ? Notification.permission : 'denied');
  return (
    <div className="rounded-3xl border border-slate-200 bg-surface shadow-soft p-5 flex flex-col sm:flex-row sm:items-center gap-4">
      <span className="w-11 h-11 shrink-0 rounded-2xl bg-sky-100 text-sky-700 grid place-items-center"><BellIcon className="w-5 h-5" /></span>
      <div className="flex-1 text-sm">
        <p className="font-semibold text-slate-900">
          {!supported ? 'This browser has no notifications' : perm === 'granted' ? 'Notifications are on' : perm === 'denied' ? 'Notifications are blocked' : 'Get a notification when something is due'}
        </p>
        <p className="text-slate-500 mt-0.5">
          PetGuide checks every minute while it is open in a tab, and shows an alert here and in the bell.
          It can't notify you when the app is closed, so keep your phone's own alarm for anything critical.
          {perm === 'denied' && supported && ' To turn them on, allow notifications for this site in your browser settings.'}
        </p>
      </div>
      {supported && perm === 'default' && <Button tone="secondary" onClick={() => Notification.requestPermission().then(setPerm)}>Turn on</Button>}
    </div>
  );
};

export const Reminders: React.FC<{ pet: Pet; now: Date; alerts: Alert[]; onResolve: (a: Alert) => void }> = ({ pet, now, alerts, onResolve }) => {
  const all = useLiveQuery(() => db.t('reminders').where('petId').equals(pet.id).sortBy('dueAt'), [pet.id]);
  const [showDone, setShowDone] = useState(false);
  const nowIso = now.toISOString();
  const open = all?.filter(r => !r.done);
  const done = all?.filter(r => r.done).reverse();
  const fields = {
    fields: [
      { key: 'title', label: 'What', type: 'text' as const, placeholder: 'e.g. Flea and tick drops', wide: true },
      { key: 'type', label: 'Type', type: 'select' as const, options: TYPES },
      { key: 'repeat', label: 'Repeats', type: 'select' as const, options: REPEATS },
      { key: 'dueAt', label: 'When', type: 'datetime' as const, wide: true },
    ],
    defaults: () => ({ title: '', type: 'other', repeat: 'none', dueAt: inAnHour() }),
    toInput: (d: Record<string, string>) => ({ title: d.title.trim(), type: d.type, repeat: d.repeat, dueAt: localToIso(d.dueAt), done: d.done === 'true' }),
    fromRecord: (r: ReminderRec) => ({ title: r.title, type: r.type, repeat: r.repeat, dueAt: isoToLocal(r.dueAt), done: String(r.done) }),
    describe: (r: ReminderRec) => `"${r.title}"`,
  };
  const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-8">
      <PageHeader icon={<ClockIcon />} tile="bg-coral-100 text-coral-700" title="Reminders" subtitle={`What's due for ${pet.name}, from your reminders, medications, vaccinations and weigh-ins.`} />

      <section aria-labelledby="due-h">
        <h2 id="due-h" className="text-lg font-bold text-slate-900 mb-3">Needs attention</h2>
        <div className="rounded-3xl bg-surface border border-slate-200 shadow-soft p-5">
          {alerts.length === 0
            ? <p className="text-sm text-slate-500 flex items-center gap-2"><CheckIcon className="w-5 h-5 text-green-600" />Nothing is due or overdue right now.</p>
            : <ul className="divide-y divide-slate-200">{alerts.map(a => <AlertRow key={a.id} alert={a} onResolve={onResolve} />)}</ul>}
        </div>
      </section>

      <RecordSection table="reminders" petId={pet.id} title="Scheduled" noun="Reminder" rows={open} {...fields}
        empty={{ icon: <ClockIcon />, title: 'No upcoming reminders', body: 'Add a one-off or repeating reminder: flea treatment, grooming, a vet appointment.' }}
        renderRow={r => (
          <>
            <p className="font-semibold text-slate-900">{r.title}{r.dueAt <= nowIso && <span className="ml-2 align-middle px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">Due</span>}</p>
            <p className="text-sm text-slate-500 mt-0.5">{when(r.dueAt)}, {label(TYPES, r.type).toLowerCase()}{r.repeat !== 'none' && `, ${label(REPEATS, r.repeat).toLowerCase()}`}</p>
          </>
        )}
      />

      {done && done.length > 0 && (
        <section>
          <button onClick={() => setShowDone(s => !s)} aria-expanded={showDone} className="h-11 px-1 text-sm font-semibold text-slate-600 hover:text-slate-900">
            {showDone ? 'Hide' : 'Show'} {done.length} completed
          </button>
          {showDone && (
            <ul className="mt-2 rounded-3xl bg-surface border border-slate-200 divide-y divide-slate-200 animate-rise">
              {done.map(r => (
                <li key={r.id} className="px-5 py-3 text-sm flex items-center gap-3">
                  <CheckIcon className="w-4 h-4 text-green-600 shrink-0" />
                  <span className="flex-1 text-slate-600 line-through decoration-slate-400">{r.title}</span>
                  <span className="text-slate-500">{when(r.dueAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <NotificationCard />
    </div>
  );
};
