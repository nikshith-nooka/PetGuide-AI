import React, { useState } from 'react';
import { Pet, GroomingGuide } from '../types';
import { GroomingIcon } from './icons/FeatureIcons';
import { PageHeader, Card } from './ui';
import { groomingGuides } from '../lib/offline';
import { BREEDS } from '../data/breeds';
import { COAT_LABELS, groomingKeyFor, type GroomingKey } from '../data/grooming';
import { PET_LIBRARY_DATA } from './pet-library-data';

interface GroomingGuidesProps {
  pet: Pet;
  onBack: () => void;
}

function defaultKey(pet: Pet): GroomingKey | undefined {
  const b = BREEDS.find(x => x.name === pet.breed);
  if (b) return b.coat;
  if (pet.species !== 'other') return 'short';
  const lib = PET_LIBRARY_DATA.find(p => p.name === pet.breed);
  return lib ? groomingKeyFor(lib.category) : undefined;
}

const Steps: React.FC<{ guide: GroomingGuide }> = ({ guide }) => {
  const lines = guide.guide.split('\n').map(l => l.trim()).filter(Boolean);
  const numbered = lines.every(l => /^\d+\./.test(l));
  return (
    <div className="space-y-5 animate-rise" key={guide.topic}>
      {numbered ? (
        <ol className="space-y-3">
          {lines.map((l, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-7 h-7 shrink-0 rounded-full bg-brand-100 text-brand-700 text-sm font-bold grid place-items-center">{i + 1}</span>
              <p className="text-slate-700 leading-relaxed pt-0.5">{l.replace(/^\d+\.\s*/, '')}</p>
            </li>
          ))}
        </ol>
      ) : <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{guide.guide}</p>}
      {guide.tools.length > 0 && (
        <div className="pt-4 border-t border-slate-200">
          <p className="text-sm font-semibold text-slate-900 mb-2">You'll need</p>
          <div className="flex flex-wrap gap-2">{guide.tools.map(t => <span key={t} className="px-3 py-1 rounded-full bg-slate-100 text-sm text-slate-700">{t}</span>)}</div>
        </div>
      )}
    </div>
  );
};

export const GroomingGuides: React.FC<GroomingGuidesProps> = ({ pet, onBack }) => {
  const [key, setKey] = useState<GroomingKey | undefined>(() => defaultKey(pet));
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const guides = key ? groomingGuides(key) : [];

  const active = guides[Math.min(openIndex ?? 0, Math.max(guides.length - 1, 0))];
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <PageHeader icon={<GroomingIcon />} title="Grooming" onBack={onBack}
        subtitle={`Step-by-step care for ${pet.name}, matched to coat type.`} />

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <label className="text-sm text-slate-600 flex flex-wrap items-center gap-2">
            Coat type
            <select name="coat" value={key ?? ''} onChange={e => { setKey((e.target.value || undefined) as GroomingKey | undefined); setOpenIndex(0); }}
              className="h-11 px-3 rounded-xl border border-slate-300 bg-surface text-slate-800 font-medium" aria-label="Coat type">
              <option value="">Choose coat or pet type…</option>
              {(Object.keys(COAT_LABELS) as GroomingKey[]).map(k => <option key={k} value={k}>{COAT_LABELS[k]}</option>)}
            </select>
          </label>
        </div>
        {guides.length ? (
          <>
            <div className="flex gap-1 p-1 rounded-2xl bg-slate-100 overflow-x-auto mb-6" role="tablist" aria-label="Grooming topics">
              {guides.map((g, i) => (
                <button key={g.topic} role="tab" aria-selected={active === g} onClick={() => setOpenIndex(i)}
                  className={`flex-1 whitespace-nowrap h-11 px-4 rounded-xl text-sm font-semibold transition ${active === g ? 'bg-surface shadow-lift text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}>
                  {g.topic}
                </button>
              ))}
            </div>
            {active && <Steps guide={active} />}
          </>
        ) : (
          <div className="rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center">
            <p className="font-semibold text-slate-800">No routine for this kind of pet yet</p>
            <p className="text-sm text-slate-500 mt-1">Pick a coat type above, or see the care notes in the Pet Library.</p>
          </div>
        )}
      </Card>
    </div>
  );
};
