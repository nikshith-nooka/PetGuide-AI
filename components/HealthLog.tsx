import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pet } from '../types';
import { db, update } from '../lib/db';
import { lastDoseDue } from '../lib/alerts';
import { PageHeader, useToast } from './ui';
import { RecordSection, today, opt, num } from './RecordSection';
import { ClipboardIcon, CheckIcon } from './icons/ShellIcons';
import { StethoscopeIcon, NutritionIcon, VetIcon, FirstAidIcon } from './icons/FeatureIcons';

const TABS = [
  { id: 'medications', label: 'Medications' },
  { id: 'vaccinations', label: 'Vaccinations' },
  { id: 'vetVisits', label: 'Vet visits' },
  { id: 'meals', label: 'Meals' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const fmtDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const list = (v: string) => v.split(',').map(s => s.trim()).filter(Boolean);

export const HealthLog: React.FC<{ pet: Pet; now: Date }> = ({ pet, now }) => {
  const [tab, setTab] = useState<Tab>('medications');
  const toast = useToast();
  const by = <T extends 'medications' | 'vaccinations' | 'vetVisits' | 'meals'>(t: T, key: string) =>
    () => db.t(t).where('petId').equals(pet.id).reverse().sortBy(key);
  const meds = useLiveQuery(by('medications', 'start'), [pet.id]);
  const vax = useLiveQuery(by('vaccinations', 'date'), [pet.id]);
  const visits = useLiveQuery(by('vetVisits', 'date'), [pet.id]);
  const meals = useLiveQuery(by('meals', 'date'), [pet.id]);
  const counts: Record<Tab, number | undefined> = { medications: meds?.length, vaccinations: vax?.length, vetVisits: visits?.length, meals: meals?.length };
  const max = today();

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    const next = TABS[(i + d + TABS.length) % TABS.length].id;
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <PageHeader icon={<ClipboardIcon />} title="Health records" subtitle={`${pet.name}'s medicines, vaccinations, vet visits and meals, kept on this device.`} />

      <div className="flex gap-1 overflow-x-auto rounded-full bg-raised border border-slate-200 p-1 mb-6 w-full sm:w-fit" role="tablist" aria-label="Health records">
        {TABS.map((t, i) => (
          <button key={t.id} id={`tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)} onKeyDown={e => onKey(e, i)}
            className={`press h-10 px-4 shrink-0 rounded-full text-sm font-semibold inline-flex items-center gap-2 ${tab === t.id ? 'bg-surface shadow-lift text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}>
            {t.label}
            {counts[t.id] ? <span className="min-w-5 h-5 px-1.5 rounded-full bg-slate-200 text-slate-700 text-xs grid place-items-center tabular-nums">{counts[t.id]}</span> : null}
          </button>
        ))}
      </div>

      <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab} className="animate-page">
        {tab === 'medications' && (
          <RecordSection table="medications" petId={pet.id} title="Medications" noun="Medication" rows={meds}
            empty={{ icon: <FirstAidIcon />, title: 'No medications', body: `Add ${pet.name}'s medicines with dose times, and you'll get a reminder when each dose is due.` }}
            fields={[
              { key: 'name', label: 'Medicine', type: 'text', placeholder: 'e.g. Apoquel' },
              { key: 'dose', label: 'Dose', type: 'text', placeholder: 'e.g. 1 tablet (16 mg)' },
              { key: 'times', label: 'Dose times', type: 'text', placeholder: '08:00, 20:00', hint: '24-hour times, separated by commas.' },
              { key: 'everyNDays', label: 'Repeat every (days)', type: 'number', hint: '1 = every day, 7 = weekly.' },
              { key: 'start', label: 'Start date', type: 'date' },
              { key: 'end', label: 'End date (optional)', type: 'date' },
            ]}
            defaults={() => ({ name: '', dose: '', times: '08:00', everyNDays: '1', start: today(), end: '' })}
            toInput={d => ({ name: d.name.trim(), dose: d.dose.trim(), times: list(d.times), everyNDays: Number(d.everyNDays), start: d.start, end: opt(d.end) })}
            fromRecord={r => ({ name: r.name, dose: r.dose, times: r.times.join(', '), everyNDays: String(r.everyNDays), start: r.start, end: r.end ?? '' })}
            describe={r => r.name}
            renderRow={r => {
              const due = lastDoseDue(r, now);
              const given = r.lastGivenAt ? new Date(r.lastGivenAt) : undefined;
              const ended = r.end && r.end < max;
              return (
                <>
                  <p className="font-semibold text-slate-900">{r.name} <span className="font-normal text-slate-500">{r.dose}</span></p>
                  <p className="text-sm text-slate-500 mt-0.5">
                    {r.times.join(', ')} {r.everyNDays === 1 ? 'every day' : `every ${r.everyNDays} days`}, from {fmtDay(r.start)}{r.end ? ` to ${fmtDay(r.end)}` : ''}
                  </p>
                  <p className="text-xs mt-1 text-slate-500">
                    {ended ? 'Course finished' : given ? `Last given ${given.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : 'Not marked as given yet'}
                    {!ended && due && (!given || given < due) && <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">Dose due</span>}
                  </p>
                </>
              );
            }}
            rowActions={r => (
              <button onClick={async () => { await update('medications', r.id, { lastGivenAt: new Date().toISOString() }); toast({ title: `${r.name} marked as given`, tone: 'success' }); }}
                className="h-10 px-3 rounded-lg text-sm font-semibold text-brand-700 hover:bg-brand-50 inline-flex items-center gap-1.5">
                <CheckIcon className="w-4 h-4" />Given
              </button>
            )}
          />
        )}
        {tab === 'vaccinations' && (
          <RecordSection table="vaccinations" petId={pet.id} title="Vaccinations" noun="Vaccination" rows={vax}
            empty={{ icon: <StethoscopeIcon />, title: 'No vaccinations', body: 'Add each shot with its next due date to get a reminder two weeks before.' }}
            fields={[
              { key: 'name', label: 'Vaccine', type: 'text', placeholder: 'e.g. Rabies', wide: true },
              { key: 'date', label: 'Date given', type: 'date', max },
              { key: 'nextDue', label: 'Next due (optional)', type: 'date' },
            ]}
            defaults={() => ({ name: '', date: today(), nextDue: '' })}
            toInput={d => ({ name: d.name.trim(), date: d.date, nextDue: opt(d.nextDue) })}
            fromRecord={r => ({ name: r.name, date: r.date, nextDue: r.nextDue ?? '' })}
            describe={r => `${r.name} vaccination`}
            renderRow={r => {
              const overdue = r.nextDue && r.nextDue < max;
              return (
                <>
                  <p className="font-semibold text-slate-900">{r.name}</p>
                  <p className="text-sm text-slate-500 mt-0.5">Given {fmtDay(r.date)}{r.nextDue && <>, next due <span className={overdue ? 'text-red-700 font-semibold' : ''}>{fmtDay(r.nextDue)}</span></>}</p>
                </>
              );
            }}
          />
        )}
        {tab === 'vetVisits' && (
          <RecordSection table="vetVisits" petId={pet.id} title="Vet visits" noun="Vet visit" rows={visits}
            empty={{ icon: <VetIcon />, title: 'No vet visits', body: 'Keep a short note after each visit: why you went and what the vet said.' }}
            fields={[
              { key: 'date', label: 'Date', type: 'date', max },
              { key: 'clinic', label: 'Clinic', type: 'text' },
              { key: 'reason', label: 'Reason', type: 'text', wide: true, placeholder: 'e.g. Annual check-up' },
              { key: 'notes', label: 'Notes (optional)', type: 'textarea', wide: true },
            ]}
            defaults={() => ({ date: today(), clinic: '', reason: '', notes: '' })}
            toInput={d => ({ date: d.date, clinic: d.clinic.trim(), reason: d.reason.trim(), notes: opt(d.notes) })}
            fromRecord={r => ({ date: r.date, clinic: r.clinic, reason: r.reason, notes: r.notes ?? '' })}
            describe={r => `visit on ${fmtDay(r.date)}`}
            renderRow={r => (
              <>
                <p className="font-semibold text-slate-900">{r.reason}</p>
                <p className="text-sm text-slate-500 mt-0.5">{r.clinic}, {fmtDay(r.date)}</p>
                {r.notes && <p className="text-sm text-slate-600 mt-1 line-clamp-2">{r.notes}</p>}
              </>
            )}
          />
        )}
        {tab === 'meals' && (
          <RecordSection table="meals" petId={pet.id} title="Meals" noun="Meal" rows={meals}
            empty={{ icon: <NutritionIcon />, title: 'No meals logged', body: 'Log food changes or a few days of meals to show your vet.' }}
            fields={[
              { key: 'date', label: 'Date', type: 'date', max },
              { key: 'food', label: 'Food', type: 'text', placeholder: 'e.g. Chicken kibble' },
              { key: 'grams', label: 'Grams (optional)', type: 'number' },
              { key: 'kcal', label: 'Calories (optional)', type: 'number' },
            ]}
            defaults={() => ({ date: today(), food: '', grams: '', kcal: '' })}
            toInput={d => ({ date: d.date, food: d.food.trim(), grams: num(d.grams), kcal: num(d.kcal) })}
            fromRecord={r => ({ date: r.date, food: r.food, grams: r.grams?.toString() ?? '', kcal: r.kcal?.toString() ?? '' })}
            describe={r => `${r.food} on ${fmtDay(r.date)}`}
            renderRow={r => (
              <>
                <p className="font-semibold text-slate-900">{r.food}</p>
                <p className="text-sm text-slate-500 mt-0.5">{fmtDay(r.date)}{r.grams ? `, ${r.grams} g` : ''}{r.kcal ? `, ${r.kcal} kcal` : ''}</p>
              </>
            )}
          />
        )}
      </div>
    </div>
  );
};
