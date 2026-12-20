import React, { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pet, NutritionPlan } from '../types';
import { DownloadIcon } from './icons/ActionIcons';
import { PageHeader, useToast, ErrorText } from './ui';
import { NutritionIcon } from './icons/FeatureIcons';
import { SparklesIcon } from './icons/SparklesIcon';
import { buildNutritionPlan } from '../lib/offline';
import { DEFAULT_KCAL_PER_CUP, TOXIC_FOODS, nutritionPlan, type Activity, type Goal, type LifeStage, type NutritionInput } from '../lib/nutrition';
import { create, db, logActivity } from '../lib/db';
import { nutritionDefaults } from '../lib/personalize';
import { download } from '../lib/store';

interface NutritionPlannerProps {
  pet: Pet;
  onBack: () => void;
}

const InfoCard: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="rounded-2xl bg-surface border border-slate-200 p-4">
    <h4 className="font-semibold text-slate-900 mb-2">{title}</h4>
    <div className="text-slate-600 text-sm">{children}</div>
  </div>
);

const label = 'block text-sm font-medium text-slate-700';
const field = 'mt-1.5 block w-full h-11 px-3 bg-surface border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20';

export const NutritionPlanner: React.FC<NutritionPlannerProps> = ({ pet, onBack }) => {
  // Starting values come from the profile (species, life stage, neutered, activity, weight-control need).
  const defaults = nutritionDefaults(pet, undefined);
  const [species, setSpecies] = useState<'dog' | 'cat'>(defaults.species);
  const [weight, setWeight] = useState('');
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg');
  const [target, setTarget] = useState('');
  const [lifeStage, setLifeStage] = useState<LifeStage>(defaults.lifeStage);
  const [neutered, setNeutered] = useState(defaults.neutered);
  const [activity, setActivity] = useState<Activity>(defaults.activity);
  const [goal, setGoal] = useState<Goal>(defaults.goal);
  const [kcalPerCup, setKcalPerCup] = useState('');
  const [plan, setPlan] = useState<NutritionPlan | null>(null);
  const [input, setInput] = useState<NutritionInput | null>(null);
  const [saved, setSaved] = useState(false);
  const toast = useToast();

  // Prefill from the profile: latest logged weight, life stage from the birthday, neuter status.
  const latest = useLiveQuery(() => db.t('weights').where('[petId+date]').between([pet.id, ''], [pet.id, '￿']).last(), [pet.id]);
  const lastPlan = useLiveQuery(() => db.t('plans').where('petId').equals(pet.id).reverse().sortBy('createdAt').then(r => r[0] ?? null), [pet.id]);
  const prefilled = useRef(false);
  useEffect(() => {
    if (latest && !prefilled.current && !weight) { setWeight(String(latest.kg)); setUnit('kg'); }
    if (latest !== undefined) prefilled.current = true;
  }, [latest, weight]);

  const toKg = (v: string) => (unit === 'lb' ? parseFloat(v) * 0.4536 : parseFloat(v));
  const weightKg = toKg(weight);
  const valid = weightKg > 0 && weightKg < 120;
  const [touched, setTouched] = useState(false);
  const weightError = touched && !valid ? (weight ? 'Enter a weight between 0 and 120 kg (265 lb).' : 'Enter the current weight.') : undefined;

  const generatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    const i: NutritionInput = {
      species, weightKg, lifeStage, neutered, activity, goal,
      targetKg: goal === 'lose' && toKg(target) > 0 ? toKg(target) : undefined,
      kcalPerCup: parseFloat(kcalPerCup) > 0 ? parseFloat(kcalPerCup) : DEFAULT_KCAL_PER_CUP[species],
    };
    setInput(i);
    setSaved(false);
    setPlan(buildNutritionPlan(i));
  };

  const savePlan = async () => {
    if (!plan || !input) return;
    try {
      const kcal = nutritionPlan(input).dailyKcal;
      await create('plans', { petId: pet.id, kcalPerDay: kcal, summary: `${plan.dailyCalories}. ${plan.feedingSchedule}`.slice(0, 500), input: { ...input } });
      await logActivity('Nutrition plan', `${kcal} kcal a day`, pet.id);
      setSaved(true);
      toast({ title: 'Plan saved', detail: `Saved to ${pet.name}'s profile.`, tone: 'success' });
    } catch (e) {
      toast({ title: 'Could not save the plan', detail: (e as Error).message, tone: 'warning' });
    }
  };

  const handleDownload = () => {
    if (!plan) return;
    const content = `Nutrition Plan for ${pet.name}
=======================================
Pet Profile: ${pet.breed} (${species}), ${weight} ${unit}
=======================================

Est. Daily Calories:
${plan.dailyCalories}

Feeding Schedule:
${plan.feedingSchedule}

Meal Suggestions:
${plan.mealSuggestions.map(ms => `  - ${ms.meal}: ${ms.food} - ${ms.portion}`).join('\n')}

Healthy Snacks:
${plan.healthySnacks.map(s => `- ${s}`).join('\n')}

Foods to Avoid:
${plan.foodsToAvoid.map(f => `- ${f}`).join('\n')}

General Tips:
${plan.generalTips}

Disclaimer:
${plan.disclaimer}
`;
    download(`nutrition-plan-for-${pet.name.toLowerCase().replace(/\s/g, '-')}.txt`, content, 'text/plain');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <PageHeader icon={<NutritionIcon />} title="Nutrition" onBack={onBack}
        subtitle={`Daily calories and portions for ${pet.name}, worked out from weight, life stage and activity.`} />

      {pet.species === 'other' && (
        <div className="mb-5 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
          The calculator uses dog and cat formulas. For a {pet.breed}, follow the diet notes in the Pet Library and ask an exotics vet.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-5 items-start">
        <form onSubmit={generatePlan} className="rounded-2xl bg-surface border border-slate-200 p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 lg:sticky lg:top-6">
          <fieldset className="sm:col-span-2">
            <legend className={label}>Species</legend>
            <div className="mt-1.5 inline-flex rounded-xl bg-slate-100 p-1 w-full">
              {(['dog', 'cat'] as const).map(sp => (
                <button type="button" key={sp} onClick={() => setSpecies(sp)} aria-pressed={species === sp}
                  className={`flex-1 h-10 rounded-lg text-sm font-semibold capitalize transition ${species === sp ? 'bg-surface shadow-lift text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}>{sp}</button>
              ))}
            </div>
          </fieldset>
          <div className="sm:col-span-2">
            <span className={label}>Current weight</span>
            <div className="flex gap-2">
              <input name="weight" type="number" min="0" step="0.1" inputMode="decimal" value={weight} onChange={e => setWeight(e.target.value)} onBlur={() => setTouched(true)}
                className={`${field} ${weightError ? '!border-red-400' : ''}`} placeholder="e.g. 12" aria-label="Current weight"
                aria-invalid={!!weightError || undefined} aria-describedby={weightError ? 'weight-err' : 'weight-hint'} />
              <select name="unit" value={unit} onChange={e => setUnit(e.target.value as 'kg' | 'lb')} className={`${field.replace('w-full', '')} w-24 shrink-0`} aria-label="Weight unit">
                <option value="kg">kg</option>
                <option value="lb">lb</option>
              </select>
            </div>
            {weightError ? <ErrorText id="weight-err" className="mt-1.5">{weightError}</ErrorText>
              : <p id="weight-hint" className="mt-1.5 text-xs text-slate-500">{latest ? `From ${pet.name}'s last weigh-in on ${latest.date}.` : 'Log weights on the profile to fill this in automatically.'}</p>}
          </div>
          <label className={label}>Life stage
            <select name="life-stage" value={lifeStage} onChange={e => setLifeStage(e.target.value as LifeStage)} className={field}>
              <option value="young">{species === 'dog' ? 'Puppy under 4 months' : 'Kitten'}</option>
              <option value="growing">{species === 'dog' ? 'Puppy 4-12 months' : 'Kitten 4-12 months'}</option>
              <option value="adult">Adult</option>
              <option value="senior">Senior ({species === 'dog' ? '7+' : '10+'} years)</option>
            </select>
          </label>
          <label className={label}>Neutered or spayed
            <select name="neutered" value={neutered ? 'yes' : 'no'} onChange={e => setNeutered(e.target.value === 'yes')} className={field}>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
          <label className={label}>Activity
            <select name="activity" value={activity} onChange={e => setActivity(e.target.value as Activity)} className={field}>
              <option value="low">Low (mostly resting, indoor)</option>
              <option value="normal">Normal (daily walks, play)</option>
              <option value="high">High (working, sport)</option>
            </select>
          </label>
          <label className={label}>Goal
            <select name="goal" value={goal} onChange={e => setGoal(e.target.value as Goal)} className={field}>
              <option value="maintain">Maintain weight</option>
              <option value="lose">Lose weight</option>
            </select>
          </label>
          {goal === 'lose' && (
            <label className={label}>Target weight ({unit}, ask your vet)
              <input name="target-weight" type="number" min="0" step="0.1" value={target} onChange={e => setTarget(e.target.value)} className={field} placeholder="optional" />
            </label>
          )}
          <label className={label}>Food energy, kcal per cup
            <input name="kcal-per-cup" type="number" min="0" value={kcalPerCup} onChange={e => setKcalPerCup(e.target.value)} className={field} placeholder={`${DEFAULT_KCAL_PER_CUP[species]} if unknown`} />
          </label>
          <button type="submit" className="sm:col-span-2 h-12 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:opacity-50 transition flex items-center justify-center gap-2">
            <SparklesIcon className="w-5 h-5" />
            {plan ? 'Recalculate' : 'Calculate plan'}
          </button>
        </form>

        {!plan ? (
          <div className="space-y-4">
            <div className="rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center">
              <p className="font-semibold text-slate-800">Enter {pet.name}'s weight to see a plan</p>
              <p className="text-sm text-slate-500 mt-1">You'll get daily calories, cups per meal, snacks and foods to avoid.</p>
            </div>
            {lastPlan && (
              <InfoCard title="Last saved plan">
                <p>{lastPlan.summary}</p>
                <p className="text-xs text-slate-500 mt-1">Saved {new Date(lastPlan.createdAt).toLocaleDateString()}</p>
              </InfoCard>
            )}
            <InfoCard title={`Foods that are toxic to ${species}s`}>
              <div className="flex flex-wrap gap-2">{TOXIC_FOODS[species].map(f => <span key={f} className="px-3 py-1 rounded-full bg-red-50 border border-red-200 text-red-800">{f}</span>)}</div>
            </InfoCard>
          </div>
        ) : (
          <div className="space-y-4 animate-rise">
            <div className="rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 text-white p-6 shadow-lift">
              <p className="text-brand-200 text-sm">{pet.name} needs about</p>
              <p className="text-4xl font-extrabold tracking-tight mt-1">{plan.dailyCalories}</p>
              <p className="mt-3 text-brand-100">{plan.feedingSchedule}</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {plan.mealSuggestions.map(ms => (
                <div key={ms.meal} className="rounded-2xl bg-surface border border-slate-200 p-4 text-sm">
                  <p className="font-bold text-slate-900">{ms.meal}</p>
                  <p className="text-slate-600 mt-1">{ms.food}</p>
                  <p className="mt-2 font-semibold text-brand-700">{ms.portion}</p>
                </div>
              ))}
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <InfoCard title="Healthy snacks">
                <ul className="space-y-1">{plan.healthySnacks.map((item, i) => <li key={i}>{item}</li>)}</ul>
              </InfoCard>
              <InfoCard title="Never feed">
                <div className="flex flex-wrap gap-1.5">{plan.foodsToAvoid.map((item, i) => <span key={i} className="px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-800">{item}</span>)}</div>
              </InfoCard>
            </div>
            <details className="rounded-2xl bg-surface border border-slate-200 p-4 text-sm group">
              <summary className="font-semibold text-slate-900 cursor-pointer">How this was calculated</summary>
              <p className="mt-2 text-slate-600 whitespace-pre-wrap leading-relaxed">{plan.generalTips}</p>
            </details>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 max-w-md">{plan.disclaimer}</p>
              <div className="flex flex-wrap gap-2">
                <button onClick={savePlan} disabled={saved} className="h-11 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold transition disabled:opacity-60">
                  {saved ? 'Saved to profile' : 'Save to profile'}
                </button>
                <button onClick={handleDownload} className="h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold inline-flex items-center gap-2 transition">
                  <DownloadIcon className="w-5 h-5" /> Download plan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
