// Notifications centre: every alert across all pets grouped into overdue, today and upcoming (with snooze and done),
// then recent care updates.
import React from 'react';
import type { Pet } from '../types';
import { groupAlerts, type Alert } from '../lib/alerts';
import type { View } from '../lib/routes';
import { AlertRow } from './Shell';
import { useCareHistory, timeAgo } from './Dashboard';
import { Card, EmptyState, PageHeader, Skeleton } from './ui';
import { BellIcon, CheckIcon } from './icons/ShellIcons';

interface Props {
  alerts: Alert[]; upcoming: Alert[]; now: Date; pets: Pet[];
  onResolve: (a: Alert) => void; onSnooze: (a: Alert, until: Date) => void; navigate: (v: View) => void;
}

export const Notifications: React.FC<Props> = ({ alerts, upcoming, now, pets, onResolve, onSnooze, navigate }) => {
  const history = useCareHistory(null, 20);
  const name = (id?: string) => pets.find(p => p.id === id)?.name;
  const g = groupAlerts([...alerts, ...upcoming.filter(u => !alerts.some(a => a.id === u.id))], now);
  const groups = [
    { id: 'n-overdue', title: 'Overdue', items: g.overdue, empty: 'Nothing overdue.', snooze: true },
    { id: 'n-today', title: 'Today', items: g.today, empty: 'Nothing else due today.', snooze: true },
    { id: 'n-upcoming', title: 'Coming up', items: g.upcoming, empty: 'No reminders in the next 7 days, and no vaccinations due in the next 2 weeks.', snooze: false },
  ];
  const total = g.overdue.length + g.today.length + g.upcoming.length;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-5">
      <PageHeader icon={<BellIcon />} title="Notifications" subtitle="What needs doing for your pets, and what changed recently." />

      <p className="text-sm text-slate-600 rounded-2xl bg-raised px-4 py-3">
        PetGuide checks for due care every minute <strong className="font-semibold text-slate-800">while it is open in a tab</strong>. There is no server, so it can't notify you when the app is closed: keep your phone's own alarm for anything critical.
      </p>

      {total === 0 ? (
        <Card className="p-5 sm:p-6">
          <EmptyState icon={<CheckIcon />} title="All caught up">Due medicines, vaccinations, reminders and weight changes will appear here.</EmptyState>
        </Card>
      ) : groups.map(gr => (
        <Card key={gr.id} className="p-5 sm:p-6" role="region" aria-labelledby={gr.id}>
          <h2 id={gr.id} className="font-display text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
            {gr.title}
            {gr.items.length > 0 && <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${gr.id === 'n-overdue' ? 'bg-amber-100 text-amber-800' : 'bg-raised text-slate-700'}`}>{gr.items.length}</span>}
          </h2>
          {gr.items.length === 0 ? <p className="text-sm text-slate-600">{gr.empty}</p> : (
            <ul className="divide-y divide-slate-200">
              {gr.items.map(a => <AlertRow key={a.id} alert={a} petName={pets.length > 1 ? name(a.petId) : undefined} onOpen={v => navigate(v)} onResolve={onResolve} onSnooze={gr.snooze ? onSnooze : undefined} />)}
            </ul>
          )}
        </Card>
      ))}

      <Card className="p-5 sm:p-6" role="region" aria-labelledby="n-recent">
        <h2 id="n-recent" className="font-display text-lg font-semibold text-slate-900 mb-4">Recent updates</h2>
        {history === undefined ? <div className="space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
          : history.length === 0 ? <p className="text-sm text-slate-600">Nothing yet. Records, finished reminders, scans and checks will be listed here.</p>
          : (
            <ol className="space-y-3">
              {history.map(h => (
                <li key={h.id} className="flex items-start gap-3">
                  <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${h.dot}`} aria-hidden="true" />
                  <p className="flex-1 text-sm text-slate-800">
                    <span className="font-semibold">{h.kind}</span>: {h.text}
                    {pets.length > 1 && name(h.petId) && <span className="text-slate-500"> ({name(h.petId)})</span>}
                  </p>
                  <span className="text-xs text-slate-500 shrink-0">{h.at.length === 10 ? new Date(`${h.at}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : timeAgo(h.at)}</span>
                </li>
              ))}
            </ol>
          )}
      </Card>
    </div>
  );
};
