import React, { useState } from 'react';
import { Pet, NutritionPlan } from '../types';
import { DownloadIcon } from './icons/ActionIcons';
import { PageHeader } from './ui';
import { NutritionIcon } from './icons/FeatureIcons';
import { SparklesIcon } from './icons/SparklesIcon';
import { buildNutritionPlan } from '../lib/offline';
import { DEFAULT_KCAL_PER_CUP, TOXIC_FOODS, type Activity, type Goal, type LifeStage } from '../lib/nutrition';

interface NutritionPlannerProps {
  pet: Pet;
  onBack: () => void;
}

const InfoCard: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="rounded-2xl bg-surface border border-slate-200 shadow-soft p-4">
    <h4 className="font-semibold text-slate-900 mb-2">{title}</h4>
    <div className="text-slate-600 text-sm">{children}</div>
  </div>
);

const label = 'block text-sm font-medium text-slate-700';
const field = 'mt-1.5 block w-full h-11 px-3 bg-surface border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20';

export const NutritionPlanner: React.FC<NutritionPlannerProps> = ({ pet, onBack }) => {
  const [species, setSpecies] = useState<'dog' | 'cat'>(pet.species === 'cat' ? 'cat' : 'dog');
  const [weight, setWeight] = useState('');
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg');
  const [target, setTarget] = useState('');
  const [lifeStage, setLifeStage] = useState<LifeStage>('adult');
  const [neutered, setNeutered] = useState(true);
  const [activity, setActivity] = useState<Activity>('normal');
  const [goal, setGoal] = useState<Goal>('maintain');
  const [kcalPerCup, setKcalPerCup] = useState('');
  const [plan, setPlan] = useState<NutritionPlan | null>(null);

  const toKg = (v: string) => (unit === 'lb' ? parseFloat(v) * 0.4536 : parseFloat(v));
  const weightKg = toKg(weight);
  const valid = weightKg > 0 && weightKg < 120;

  const generatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setPlan(buildNutritionPlan({
      species, weightKg, lifeStage, neutered, activity, goal,
      targetKg: goal === 'lose' && toKg(target) > 0 ? toKg(target) : undefined,
      kcalPerCup: parseFloat(kcalPerCup) > 0 ? parseFloat(kcalPerCup) : DEFAULT_KCAL_PER_CUP[species],
    }));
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
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `nutrition-plan-for-${pet.name.toLowerCase().replace(/\s/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <PageHeader icon={<NutritionIcon />} title="Nutrition Planner" onBack={onBack}
        subtitle={`Daily calories and portions for ${pet.name}, worked out from weight, life stage and activity.`} />

      {pet.species === 'other' && (
        <div className="mb-5 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
          The calculator uses dog and cat formulas. For a {pet.breed}, follow the diet notes in the Pet Library and ask an exotics vet.
        </div>
      )}

      <div className="grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-5 items-start">
        <form onSubmit={generatePlan} className="rounded-3xl bg-surface border border-slate-200 shadow-soft p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 lg:sticky lg:top-6">
          <fieldset className="sm:col-span-2">
            <legend className={label}>Species</legend>
            <div className="mt-1.5 inline-flex rounded-xl bg-slate-100 p-1 w-full">
              {(['dog', 'cat'] as const).map(sp => (
                <button type="button" key={sp} onClick={() => setSpecies(sp)} aria-pressed={species === sp}
                  className={`flex-1 h-10 rounded-lg text-sm font-semibold capitalize transition ${species === sp ? 'bg-surface shadow-soft text-indigo-700' : 'text-slate-600 hover:text-slate-900'}`}>{sp}</button>
              ))}
            </div>
          </fieldset>
          <div className="sm:col-span-2">
            <span className={label}>Current weight</span>
            <div className="flex gap-2">
              <input type="number" min="0" step="0.1" required value={weight} onChange={e => setWeight(e.target.value)} className={field} placeholder="e.g. 12" aria-label="Current weight" />
              <select value={unit} onChange={e => setUnit(e.target.value as 'kg' | 'lb')} className={`${field.replace('w-full', '')} w-24 shrink-0`} aria-label="Weight unit">
                <option value="kg">kg</option>
                <option value="lb">lb</option>
              </select>
            </div>
          </div>
          <label className={label}>Life stage
            <select value={lifeStage} onChange={e => setLifeStage(e.target.value as LifeStage)} className={field}>
              <option value="young">{species === 'dog' ? 'Puppy under 4 months' : 'Kitten'}</option>
              <option value="growing">{species === 'dog' ? 'Puppy 4-12 months' : 'Kitten 4-12 months'}</option>
              <option value="adult">Adult</option>
              <option value="senior">Senior ({species === 'dog' ? '7+' : '10+'} years)</option>
            </select>
          </label>
          <label className={label}>Neutered or spayed
            <select value={neutered ? 'yes' : 'no'} onChange={e => setNeutered(e.target.value === 'yes')} className={field}>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
          <label className={label}>Activity
            <select value={activity} onChange={e => setActivity(e.target.value as Activity)} className={field}>
              <option value="low">Low (mostly resting, indoor)</option>
              <option value="normal">Normal (daily walks, play)</option>
              <option value="high">High (working, sport)</option>
            </select>
          </label>
          <label className={label}>Goal
            <select value={goal} onChange={e => setGoal(e.target.value as Goal)} className={field}>
              <option value="maintain">Maintain weight</option>
              <option value="lose">Lose weight</option>
            </select>
          </label>
          {goal === 'lose' && (
            <label className={label}>Target weight ({unit}, ask your vet)
              <input type="number" min="0" step="0.1" value={target} onChange={e => setTarget(e.target.value)} className={field} placeholder="optional" />
            </label>
          )}
          <label className={label}>Food energy, kcal per cup
            <input type="number" min="0" value={kcalPerCup} onChange={e => setKcalPerCup(e.target.value)} className={field} placeholder={`${DEFAULT_KCAL_PER_CUP[species]} if unknown`} />
          </label>
          <button type="submit" disabled={!valid} className="sm:col-span-2 h-12 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50 transition flex items-center justify-center gap-2">
            <SparklesIcon className="w-5 h-5" />
            {plan ? 'Recalculate' : 'Calculate plan'}
          </button>
        </form>

        {!plan ? (
          <div className="space-y-4">
            <div className="rounded-3xl border-2 border-dashed border-slate-300 p-8 text-center">
              <p className="font-semibold text-slate-800">Enter {pet.name}'s weight to see a plan</p>
              <p className="text-sm text-slate-500 mt-1">You'll get daily calories, cups per meal, snacks and foods to avoid.</p>
            </div>
            <InfoCard title={`Foods that are toxic to ${species}s`}>
              <div className="flex flex-wrap gap-2">{TOXIC_FOODS[species].map(f => <span key={f} className="px-3 py-1 rounded-full bg-red-50 border border-red-200 text-red-800">{f}</span>)}</div>
            </InfoCard>
          </div>
        ) : (
          <div className="space-y-4 animate-rise">
            <div className="rounded-3xl bg-gradient-to-br from-indigo-700 to-indigo-900 text-white p-6 shadow-lift">
              <p className="text-indigo-200 text-sm">{pet.name} needs about</p>
              <p className="text-4xl font-extrabold tracking-tight mt-1">{plan.dailyCalories}</p>
              <p className="mt-3 text-indigo-100">{plan.feedingSchedule}</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {plan.mealSuggestions.map(ms => (
                <div key={ms.meal} className="rounded-2xl bg-surface border border-slate-200 shadow-soft p-4 text-sm">
                  <p className="font-bold text-slate-900">{ms.meal}</p>
                  <p className="text-slate-600 mt-1">{ms.food}</p>
                  <p className="mt-2 font-semibold text-indigo-700">{ms.portion}</p>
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
              <button onClick={handleDownload} className="h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold inline-flex items-center gap-2 transition">
                <DownloadIcon className="w-5 h-5" /> Download plan
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
