// The per-pet care plan (lib/carePlan.ts): a compact list for home and the full screen with "What PetGuide knows".
// Accepting an item creates a real reminder; dismissing hides it. Both are stored per pet and can be reset.
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Pet, FeatureView } from '../types';
import { create, db, logActivity, remove, restore } from '../lib/db';
import { carePlan, whatWeKnow, type PlanFacts, type PlanItem } from '../lib/carePlan';
import { Button, Card, ConfirmDialog, PageHeader, Skeleton, useToast } from './ui';
import { CheckIcon, ClipboardIcon, ChevronRightIcon } from './icons/ShellIcons';

/** The plan for one pet, read live. */
export function useCarePlan(pet: Pet, now: Date) {
  return useLiveQuery(async () => {
    const byPet = <T extends 'weights' | 'vaccinations' | 'reminders' | 'vetVisits' | 'carePrefs'>(t: T) => db.t(t).where('petId').equals(pet.id).toArray();
    const [weights, vaccinations, reminders, vetVisits, prefs, medications, vets] = await Promise.all([
      byPet('weights'), byPet('vaccinations'), byPet('reminders'), byPet('vetVisits'), byPet('carePrefs'),
      db.t('medications').where('petId').equals(pet.id).count(), db.t('vets').filter(v => !v.petId || v.petId === pet.id).count(),
    ]);
    const facts: PlanFacts = { weights, vaccinations, reminders, vetVisits, medications, hasVet: vets > 0 };
    const plan = carePlan(pet, facts, prefs, now);
    return { plan, facts, prefs };
  }, [pet, now.toDateString()]);
}

function useDecide(pet: Pet) {
  const toast = useToast();
  const accept = async (i: PlanItem) => {
    try {
      const r = i.reminder ? await create('reminders', { petId: pet.id, ...i.reminder, done: false }) : undefined;
      await create('carePrefs', { petId: pet.id, itemId: i.id, decision: 'accepted', ...(r ? { reminderId: r.id } : {}) });
      await logActivity('Care plan', `Added "${i.title}" to reminders`, pet.id);
      toast({ title: 'Added to reminders', detail: r ? `${r.title}, first one ${new Date(r.dueAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : undefined, tone: 'success' });
    } catch (e) { toast({ title: 'Could not add it', detail: (e as Error).message, tone: 'warning' }); }
  };
  const dismiss = async (i: PlanItem) => {
    try {
      const p = await create('carePrefs', { petId: pet.id, itemId: i.id, decision: 'dismissed' });
      toast({ title: 'Hidden from the plan', detail: `PetGuide won't suggest "${i.title}" for ${pet.name} again.`, action: { label: 'Undo', onClick: () => { remove('carePrefs', p.id); } } });
    } catch (e) { toast({ title: 'Could not hide it', detail: (e as Error).message, tone: 'warning' }); }
  };
  return { accept, dismiss };
}

const Why: React.FC<{ item: PlanItem }> = ({ item: i }) => (
  <>
    <p className="text-sm text-slate-700 mt-1">{i.why}</p>
    <p className="text-xs text-slate-500 mt-2">
      <span className="font-semibold text-slate-600">{i.source.label}</span>
      {i.source.quote && <> · <q className="italic">{i.source.quote}</q></>}
    </p>
    {i.learned && <p className="text-xs text-brand-700 mt-1.5">{i.learned}</p>}
  </>
);

const ItemCard: React.FC<{ item: PlanItem; onAccept: () => void; onDismiss: () => void; onOpen: (v: FeatureView) => void }> = ({ item: i, onAccept, onDismiss, onOpen }) => (
  <li className="rounded-2xl bg-raised p-4">
    <p className="font-semibold text-slate-900">{i.title}</p>
    <Why item={i} />
    <div className="mt-3 flex flex-wrap gap-2">
      {i.reminder ? <Button className="h-9 px-4 text-sm" onClick={onAccept}><CheckIcon className="w-4 h-4" />Add reminder</Button>
        : i.view && <Button className="h-9 px-4 text-sm" onClick={() => onOpen(i.view!)}>{i.action}<ChevronRightIcon className="w-4 h-4" /></Button>}
      <Button tone="ghost" className="h-9 px-4 text-sm" onClick={onDismiss}>Not for us</Button>
    </div>
  </li>
);

/** Top suggestions for home and the pet profile. */
export const CarePlanList: React.FC<{ pet: Pet; now: Date; max?: number; onOpen: (v: FeatureView) => void }> = ({ pet, now, max = 3, onOpen }) => {
  const data = useCarePlan(pet, now);
  const { accept, dismiss } = useDecide(pet);
  if (!data) return <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>;
  const next = data.plan.filter(i => i.status === 'suggested').slice(0, max);
  return (
    <>
      {next.length ? (
        <ul className="space-y-2.5">{next.map(i => <ItemCard key={i.id} item={i} onAccept={() => accept(i)} onDismiss={() => dismiss(i)} onOpen={onOpen} />)}</ul>
      ) : <p className="text-sm text-slate-600">Everything in {pet.name}'s plan is on your reminders or set aside. New suggestions appear as records change.</p>}
      <button onClick={() => onOpen('care_plan')} className="press mt-3 h-9 px-3 -ml-3 rounded-full text-sm font-semibold text-brand-700 hover:bg-brand-50 inline-flex items-center gap-1">
        Full care plan and what PetGuide knows<ChevronRightIcon className="w-4 h-4" />
      </button>
    </>
  );
};

export const CarePlanScreen: React.FC<{ pet: Pet; now: Date; onOpen: (v: FeatureView) => void }> = ({ pet, now, onOpen }) => {
  const data = useCarePlan(pet, now);
  const { accept, dismiss } = useDecide(pet);
  const toast = useToast();
  const [confirmReset, setConfirmReset] = useState(false);

  const reset = async () => {
    setConfirmReset(false);
    const snaps = [];
    for (const p of data?.prefs ?? []) snaps.push(...await remove('carePrefs', p.id));
    toast({ title: `Reset what PetGuide learned about ${pet.name}`, detail: 'Hidden suggestions are back. Reminders you added stay on your list.', action: { label: 'Undo', onClick: () => { restore(snaps); } } });
  };

  if (!data) return <div className="max-w-3xl mx-auto px-4 sm:px-8 py-10 space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div>;
  const by = (s: PlanItem['status']) => data.plan.filter(i => i.status === s);
  const suggested = by('suggested'), inPlace = [...by('accepted'), ...by('covered')], dismissed = by('dismissed');
  const known = whatWeKnow(pet, data.facts, data.plan, now);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-5">
      <PageHeader icon={<ClipboardIcon />} title={`${pet.name}'s care plan`} subtitle={`Routines that fit ${pet.name}, each with the reason and where the advice comes from.`} />

      <Card className="p-5 sm:p-6" role="region" aria-labelledby="cp-next">
        <h2 id="cp-next" className="font-display text-lg font-semibold text-slate-900 mb-4">Suggested</h2>
        {suggested.length ? (
          <ul className="space-y-2.5">{suggested.map(i => <ItemCard key={i.id} item={i} onAccept={() => accept(i)} onDismiss={() => dismiss(i)} onOpen={onOpen} />)}</ul>
        ) : <p className="text-sm text-slate-600">Nothing new to suggest. Everything is on your reminders or set aside.</p>}
      </Card>

      {inPlace.length > 0 && (
        <Card className="p-5 sm:p-6" role="region" aria-labelledby="cp-done">
          <h2 id="cp-done" className="font-display text-lg font-semibold text-slate-900 mb-4">Already in place</h2>
          <ul className="space-y-3">
            {inPlace.map(i => (
              <li key={i.id} className="flex items-start gap-3">
                <CheckIcon className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
                <p className="text-sm text-slate-800"><span className="font-semibold">{i.title}</span><span className="text-slate-500"> · {i.status === 'accepted' ? 'you added it from the plan' : 'a matching reminder is already set'}</span></p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-5 sm:p-6" role="region" aria-labelledby="cp-know">
        <h2 id="cp-know" className="font-display text-lg font-semibold text-slate-900">What PetGuide knows about {pet.name}</h2>
        <p className="text-sm text-slate-600 mt-1 mb-4">The plan is built from this, all stored on this device. What you add, hide and complete changes what is suggested.</p>
        <dl className="divide-y divide-slate-200">
          {known.map(k => (
            <div key={k.label} className="py-2.5 grid grid-cols-1 sm:grid-cols-[13rem_1fr] gap-1">
              <dt className="text-sm font-semibold text-slate-600">{k.label}</dt>
              <dd className="text-sm text-slate-900">{k.value}</dd>
            </div>
          ))}
        </dl>
        {data.plan.some(i => i.learned) && (
          <ul className="mt-3 space-y-1">{data.plan.filter(i => i.learned).map(i => <li key={i.id} className="text-sm text-slate-700">{i.title}: {i.learned}</li>)}</ul>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button tone="secondary" disabled={!data.prefs.length} onClick={() => setConfirmReset(true)}>Reset what PetGuide learned</Button>
          {dismissed.length > 0 && <span className="text-sm text-slate-500">{dismissed.length} suggestion{dismissed.length === 1 ? '' : 's'} hidden</span>}
        </div>
      </Card>

      <p className="text-xs text-slate-500 text-center max-w-xl mx-auto">
        General care routines from PetGuide's built-in care notes and breed notes, not a diagnosis. Your vet knows {pet.name} best: check doses, products and timings with them, and contact a vet if {pet.name} seems unwell.
      </p>

      <ConfirmDialog open={confirmReset} title={`Reset what PetGuide learned about ${pet.name}?`} confirmLabel="Reset"
        body="Hidden suggestions come back and the plan forgets which ones you added. Reminders you already created stay on your list."
        onConfirm={reset} onCancel={() => setConfirmReset(false)} />
    </div>
  );
};
