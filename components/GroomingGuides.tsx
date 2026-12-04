import React, { useState } from 'react';
import { Pet, GroomingGuide } from '../types';
import { BackIcon } from './icons/ActionIcons';
import { GroomingIcon } from './icons/FeatureIcons';
import { ChevronDownIcon } from './icons/InfoIcons';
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

const AccordionItem: React.FC<{ guide: GroomingGuide; isOpen: boolean; onClick: () => void }> = ({ guide, isOpen, onClick }) => (
  <div className="border-b border-slate-200">
    <h2>
      <button type="button" className="flex items-center justify-between w-full p-5 font-medium text-left text-slate-700 hover:bg-slate-50" onClick={onClick} aria-expanded={isOpen}>
        <span>{guide.topic}</span>
        <ChevronDownIcon className={`w-5 h-5 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>
    </h2>
    <div className={`p-5 border-t border-slate-200 bg-surface ${isOpen ? '' : 'hidden'}`}>
      <div className="text-sm text-slate-600 space-y-4">
        <p className="whitespace-pre-wrap">{guide.guide}</p>
        {guide.tools.length > 0 && (
          <div>
            <h4 className="font-semibold text-slate-700 mb-2">Recommended Tools:</h4>
            <ul className="list-disc list-inside space-y-1">{guide.tools.map((tool, i) => <li key={i}>{tool}</li>)}</ul>
          </div>
        )}
      </div>
    </div>
  </div>
);

export const GroomingGuides: React.FC<GroomingGuidesProps> = ({ pet, onBack }) => {
  const [key, setKey] = useState<GroomingKey | undefined>(() => defaultKey(pet));
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const guides = key ? groomingGuides(key) : [];

  return (
    <div className="w-full max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 flex flex-col min-h-screen">
      <header className="flex items-center justify-between gap-3 mb-8">
        <div className="flex items-center gap-3">
          <GroomingIcon className="h-8 w-8 text-indigo-500" />
          <h1 className="text-2xl font-bold text-slate-800">Grooming Guides</h1>
        </div>
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition-colors">
          <BackIcon className="w-4 h-4" />
          Dashboard
        </button>
      </header>

      <div className="animate-fade-in bg-surface shadow-lg rounded-2xl overflow-hidden border border-slate-200">
        <div className="p-5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-800">Grooming for {pet.name} the {pet.breed}</h2>
            <p className="text-sm text-slate-500">Guides are matched to coat type. Change it if {pet.name}'s coat is different.</p>
          </div>
          <select value={key ?? ''} onChange={e => { setKey((e.target.value || undefined) as GroomingKey | undefined); setOpenIndex(0); }} className="px-3 py-2 border border-slate-300 rounded-md bg-surface text-sm" aria-label="Coat type">
            <option value="">Choose coat / pet type…</option>
            {(Object.keys(COAT_LABELS) as GroomingKey[]).map(k => <option key={k} value={k}>{COAT_LABELS[k]}</option>)}
          </select>
        </div>
        {guides.length ? (
          guides.map((guide, index) => (
            <AccordionItem key={guide.topic} guide={guide} isOpen={openIndex === index} onClick={() => setOpenIndex(openIndex === index ? null : index)} />
          ))
        ) : (
          <p className="p-5 text-sm text-slate-600">
            There's no grooming routine for this kind of pet - see its care requirements in the Pet Library, or pick a coat type above.
          </p>
        )}
      </div>
    </div>
  );
};
