// Notifications centre: every alert across all pets, then recent care updates.
import React from 'react';
import type { Pet } from '../types';
import type { Alert } from '../lib/alerts';
import type { View } from '../lib/routes';
import { AlertRow } from './Shell';
import { useCareHistory, timeAgo } from './Dashboard';
import { Card, EmptyState, PageHeader, Skeleton } from './ui';
import { BellIcon, CheckIcon } from './icons/ShellIcons';

export const Notifications: React.FC<{ alerts: Alert[]; pets: Pet[]; onResolve: (a: Alert) => void; navigate: (v: View) => void }> = ({ alerts, pets, onResolve, navigate }) => {
  const history = useCareHistory(null, 20);
  const name = (id?: string) => pets.find(p => p.id === id)?.name;
  const order = { urgent: 0, warning: 1, info: 2 } as const;
  const sorted = [...alerts].sort((a, b) => order[a.level] - order[b.level]);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-5">
      <PageHeader icon={<BellIcon />} title="Notifications" subtitle="What needs doing for your pets, and what changed recently." />

      <Card className="p-5 sm:p-6" role="region" aria-labelledby="n-now">
        <h2 id="n-now" className="font-display text-lg font-semibold text-slate-900 mb-4">Needs attention</h2>
        {sorted.length === 0 ? (
          <EmptyState icon={<CheckIcon />} title="All caught up">Due medicines, vaccinations, reminders and weight changes will appear here.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-200">
            {sorted.map(a => <AlertRow key={a.id} alert={a} onOpen={v => navigate(v)} onResolve={onResolve} />)}
          </ul>
        )}
      </Card>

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
