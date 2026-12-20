// Your data: what PetGuide keeps in this browser, plus backup, restore and delete-everything (DataCard).
import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { TABLES } from '../lib/schema';
import { DataCard } from './PetProfile';
import { Card, PageHeader } from './ui';
import { ShieldCheckIcon } from './icons/InfoIcons';

const LABEL: Record<string, string> = {
  pets: 'Pets', weights: 'Weigh-ins', meals: 'Meals', medications: 'Medications', vaccinations: 'Vaccinations',
  vetVisits: 'Vet visits', reminders: 'Reminders', symptomChecks: 'Symptom checks', skinScans: 'Skin scans',
  breedScans: 'Breed scans', feedback: 'Saved labels', vets: 'Saved vets', plans: 'Nutrition plans',
  activity: 'Activity entries', carePrefs: 'Care-plan choices',
};

export const YourData: React.FC = () => {
  const counts = useLiveQuery(() => Promise.all(TABLES.map(async t => [t, await db.t(t).count()] as const)), []);
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-5">
      <PageHeader icon={<ShieldCheckIcon />} title="Your data"
        subtitle="PetGuide has no accounts and no server. Everything below is kept only in this browser, on this device." />
      <Card className="p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-slate-900 mb-3">Kept in this browser</h2>
        {!counts ? <p className="text-sm text-slate-600">Counting…</p> : (
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2 text-sm">
            {counts.map(([t, n]) => (
              <div key={t} className="flex justify-between gap-3 border-b border-slate-200 py-1">
                <dt className="text-slate-600">{LABEL[t] ?? t}</dt><dd className="font-mono text-slate-900">{n}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-4 text-xs text-slate-600">Settings such as the theme and the photo checks saved for offline use are kept here too. Nothing is sent anywhere unless you search for a vet on a map.</p>
      </Card>
      <DataCard />
    </div>
  );
};
