import React, { useState } from 'react';
import { Pet, NutritionPlan } from '../types';
import { BackIcon, DownloadIcon } from './icons/ActionIcons';
import { NutritionIcon } from './icons/FeatureIcons';
import { SparklesIcon } from './icons/SparklesIcon';
import { buildNutritionPlan } from '../lib/offline';
import { DEFAULT_KCAL_PER_CUP, TOXIC_FOODS, type Activity, type Goal, type LifeStage } from '../lib/nutrition';

interface NutritionPlannerProps {
  pet: Pet;
  onBack: () => void;
}

const InfoCard: React.FC<{ title: string; children: React.ReactNode; className?: string }> = ({ title, children, className }) => (
  <div className={`bg-white/60 rounded-lg p-4 border border-slate-200/80 ${className}`}>
    <h4 className="font-semibold text-slate-800 mb-2 text-base">{title}</h4>
    <div className="text-slate-600 text-sm space-y-1">{children}</div>
  </div>
);

const field = 'mt-1 block w-full px-3 py-2 bg-surface border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-indigo-500';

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
    <div className="w-full max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 flex flex-col min-h-screen">
      <header className="flex items-center justify-between gap-3 mb-8">
        <div className="flex items-center gap-3">
          <NutritionIcon className="h-8 w-8 text-indigo-500" />
          <h1 className="text-2xl font-bold text-slate-800">Nutrition Planner</h1>
        </div>
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition-colors">
          <BackIcon className="w-4 h-4" />
          Dashboard
        </button>
      </header>

      {pet.species === 'other' && (
        <div className="mb-6 p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
          The calorie calculator uses dog and cat formulas. For a {pet.breed}, follow the species diet notes in the Pet Library and ask an exotics vet.
          The calculator is still available below if you want it for another pet.
        </div>
      )}

      <form onSubmit={generatePlan} className="bg-surface rounded-2xl shadow-lg p-6 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="text-sm font-medium text-gray-700">Species
          <select value={species} onChange={e => setSpecies(e.target.value as 'dog' | 'cat')} className={field}>
            <option value="dog">Dog</option>
            <option value="cat">Cat</option>
          </select>
        </label>
        <div className="text-sm font-medium text-gray-700">Current weight
          <div className="flex gap-2">
            <input type="number" min="0" step="0.1" required value={weight} onChange={e => setWeight(e.target.value)} className={field} placeholder="e.g. 12" />
            <select value={unit} onChange={e => setUnit(e.target.value as 'kg' | 'lb')} className={`${field} w-24`} aria-label="Weight unit">
              <option value="kg">kg</option>
              <option value="lb">lb</option>
            </select>
          </div>
        </div>
        <label className="text-sm font-medium text-gray-700">Life stage
          <select value={lifeStage} onChange={e => setLifeStage(e.target.value as LifeStage)} className={field}>
            <option value="young">{species === 'dog' ? 'Puppy under 4 months' : 'Kitten'}</option>
            <option value="growing">{species === 'dog' ? 'Puppy 4-12 months' : 'Kitten 4-12 months'}</option>
            <option value="adult">Adult</option>
            <option value="senior">Senior ({species === 'dog' ? '7+' : '10+'} years)</option>
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">Neutered / spayed?
          <select value={neutered ? 'yes' : 'no'} onChange={e => setNeutered(e.target.value === 'yes')} className={field}>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">Activity level
          <select value={activity} onChange={e => setActivity(e.target.value as Activity)} className={field}>
            <option value="low">Low (mostly resting / indoor)</option>
            <option value="normal">Normal (daily walks / play)</option>
            <option value="high">High (working, sport, very active)</option>
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">Goal
          <select value={goal} onChange={e => setGoal(e.target.value as Goal)} className={field}>
            <option value="maintain">Maintain weight</option>
            <option value="lose">Lose weight</option>
          </select>
        </label>
        {goal === 'lose' && (
          <label className="text-sm font-medium text-gray-700">Target weight ({unit}, ask your vet)
            <input type="number" min="0" step="0.1" value={target} onChange={e => setTarget(e.target.value)} className={field} placeholder="optional" />
          </label>
        )}
        <label className="text-sm font-medium text-gray-700">Food energy (kcal per cup, from the bag)
          <input type="number" min="0" value={kcalPerCup} onChange={e => setKcalPerCup(e.target.value)} className={field} placeholder={`default ${DEFAULT_KCAL_PER_CUP[species]}`} />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={!valid} className="w-full bg-indigo-600 text-white font-semibold py-3 px-6 rounded-lg hover:bg-indigo-700 disabled:bg-indigo-400 transition-colors flex items-center justify-center gap-2">
            <SparklesIcon className="w-5 h-5" />
            Calculate Nutrition Plan
          </button>
        </div>
      </form>

      {!plan && (
        <InfoCard title={`Foods that are toxic to ${species}s`}>
          <ul className="list-disc list-inside space-y-1 text-red-700">{TOXIC_FOODS[species].map(f => <li key={f}>{f}</li>)}</ul>
        </InfoCard>
      )}

      {plan && (
        <div className="animate-fade-in space-y-6">
          <div className="text-center">
            <h2 className="text-xl font-bold text-slate-800">Nutrition Plan for {pet.name}</h2>
            <p className="text-slate-500">{species === 'dog' ? 'Dog' : 'Cat'}, {weight} {unit}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-center">
            <InfoCard title="Est. Daily Calories" className="items-center justify-center flex flex-col">
              <p className="text-2xl font-bold text-indigo-600">{plan.dailyCalories}</p>
            </InfoCard>
            <InfoCard title="Feeding Schedule" className="items-center justify-center flex flex-col">
              <p className="text-lg font-semibold text-slate-700">{plan.feedingSchedule}</p>
            </InfoCard>
          </div>
          <InfoCard title="Meal Suggestions">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {plan.mealSuggestions.map(ms => (
                <div key={ms.meal} className="bg-slate-50 p-3 rounded-md border border-slate-200">
                  <h5 className="font-bold text-slate-700">{ms.meal}</h5>
                  <p><span className="font-semibold">Food:</span> {ms.food}</p>
                  <p><span className="font-semibold">Portion:</span> {ms.portion}</p>
                </div>
              ))}
            </div>
          </InfoCard>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <InfoCard title="Healthy Snacks">
              <ul className="list-disc list-inside space-y-1">{plan.healthySnacks.map((item, i) => <li key={i}>{item}</li>)}</ul>
            </InfoCard>
            <InfoCard title="Foods to Avoid">
              <ul className="list-disc list-inside space-y-1 text-red-700">{plan.foodsToAvoid.map((item, i) => <li key={i} className="font-medium">{item}</li>)}</ul>
            </InfoCard>
          </div>
          <InfoCard title="How this was calculated">
            <p className="whitespace-pre-wrap">{plan.generalTips}</p>
          </InfoCard>
          <div className="p-4 text-xs text-center rounded-lg bg-yellow-50 text-yellow-800 border border-yellow-200">
            <p><strong>Disclaimer:</strong> {plan.disclaimer}</p>
          </div>
          <div className="text-center pt-4">
            <button onClick={handleDownload} className="bg-green-100 text-green-700 font-semibold py-2 px-4 rounded-lg hover:bg-green-200 transition-colors inline-flex items-center gap-2">
              <DownloadIcon className="w-5 h-5" />
              Download Plan
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
