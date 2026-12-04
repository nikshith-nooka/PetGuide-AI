import React, { useState } from 'react';
import { PetAnalysisDetails } from '../types';
import { PawPrintIcon } from './icons/PawPrintIcon';

interface AnalysisResultDisplayProps {
  analysis: PetAnalysisDetails;
  onConfirm: (petName: string) => void;
}

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
    <div className="text-sm text-slate-600 mt-1 leading-relaxed">{children}</div>
  </section>
);

const Pills: React.FC<{ items: string[]; tone: string }> = ({ items, tone }) => (
  <div className="flex flex-wrap gap-1.5 mt-1.5">{items.map(i => <span key={i} className={`px-2.5 py-1 rounded-full text-xs font-medium ${tone}`}>{i}</span>)}</div>
);

export const AnalysisResultDisplay: React.FC<AnalysisResultDisplayProps> = ({ analysis, onConfirm }) => {
  const [petName, setPetName] = useState('');
  const [touched, setTouched] = useState(false);
  const invalid = touched && !petName.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (petName.trim()) onConfirm(petName.trim());
  };

  return (
    <div className="min-h-screen bg-canvas paw-print-background px-4 py-8 sm:py-14">
      <div className="w-full max-w-2xl mx-auto animate-page">
        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-700 via-indigo-800 to-indigo-950 text-white p-6 sm:p-8 pb-10 sm:pb-12 shadow-lift">
          <div className="absolute -right-10 -top-16 w-56 h-56 rounded-full bg-coral-500/25 blur-3xl" aria-hidden="true" />
          <div className="relative flex items-center gap-4">
            <span className="w-14 h-14 rounded-2xl bg-white/10 grid place-items-center"><PawPrintIcon className="w-7 h-7" /></span>
            <div>
              <p className="text-indigo-200 text-sm">Profile ready</p>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{analysis.breed}</h1>
            </div>
          </div>
          <p className="relative mt-4 text-indigo-100">Typical lifespan <strong className="text-white">{analysis.estimatedAgeSpan}</strong></p>
        </div>

        <div className="-mt-6 relative rounded-3xl bg-surface border border-slate-200 shadow-soft p-6 sm:p-8 space-y-5">
          {analysis.notes && <Section title="Temperament">{analysis.notes}</Section>}
          {analysis.idealLivingConditions && <Section title="Home and lifestyle">{analysis.idealLivingConditions}</Section>}
          {analysis.commonEatingHabits && <Section title="Eating habits">{analysis.commonEatingHabits}</Section>}
          {analysis.suggestedFoodItems.length > 0 && <Section title="Good foods"><Pills items={analysis.suggestedFoodItems} tone="bg-indigo-50 text-indigo-800 border border-indigo-200" /></Section>}
          {analysis.possibleDiseases.length > 0 && <Section title="Health issues common in this breed"><Pills items={analysis.possibleDiseases} tone="bg-amber-50 text-amber-800 border border-amber-200" /></Section>}
          <p className="text-xs text-slate-500">Typical breed information from a built-in reference, not a diagnosis of your pet.</p>

          <form onSubmit={handleSubmit} className="pt-5 border-t border-slate-200" noValidate>
            <label htmlFor="pet-name" className="block font-semibold text-slate-900">What's your pet's name?</label>
            <div className="mt-2 flex flex-col sm:flex-row gap-3">
              <input
                id="pet-name"
                type="text"
                value={petName}
                onChange={e => setPetName(e.target.value)}
                onBlur={() => setTouched(true)}
                maxLength={40}
                aria-invalid={invalid}
                aria-describedby={invalid ? 'pet-name-err' : undefined}
                className={`flex-1 h-12 px-4 rounded-xl bg-surface border text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${invalid ? 'border-red-400 focus:ring-red-500/20' : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'}`}
                placeholder="e.g. Buddy"
              />
              <button type="submit" className="h-12 px-6 rounded-xl font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition">
                Save and continue
              </button>
            </div>
            {invalid && <p id="pet-name-err" className="mt-2 text-sm text-red-700">Add a name so we can personalise the advice.</p>}
          </form>
        </div>
      </div>
    </div>
  );
};
