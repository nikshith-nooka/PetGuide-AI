import React, { useEffect, useState } from 'react';
import { PageHeader } from './ui';
import { Pet } from '../types';
import { SearchIcon } from './icons/FeatureIcons';
import { SparklesIcon } from './icons/SparklesIcon';
import { FOUND_PET_CHECKLIST, lostPetPoster } from '../lib/offline';

interface LostAndFoundProps {
  pet: Pet;
  onBack: () => void;
}

type ActiveTab = 'lost' | 'found';

const input = 'mt-1.5 block w-full h-11 px-3.5 bg-surface border border-slate-300 rounded-xl placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20';

export const LostAndFound: React.FC<LostAndFoundProps> = ({ pet, onBack }) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('lost');
  const [lastSeen, setLastSeen] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [description, setDescription] = useState('');
  // Prefilled from the profile photo; a new upload replaces it for this poster only.
  const [photo, setPhoto] = useState<string | null>(pet.photo ?? null);
  const [posterText, setPosterText] = useState('');

  useEffect(() => () => { if (photo?.startsWith('blob:')) URL.revokeObjectURL(photo); }, [photo]);

  const handleGeneratePoster = (e: React.FormEvent) => {
    e.preventDefault();
    setPosterText(lostPetPoster(pet, lastSeen.trim(), contactInfo.trim(), description.trim()));
  };

  const [title, ...body] = posterText.split('\n');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <PageHeader icon={<SearchIcon />} tile="bg-amber-100 text-amber-700" title="Lost & Found" onBack={onBack} subtitle="A printable poster if your pet is missing, and what to do if you find one." />

      <div className="inline-flex rounded-2xl bg-slate-100 p-1 mb-6" role="tablist">
        {(['lost', 'found'] as const).map(tab => (
          <button key={tab} role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)}
            className={`h-11 px-5 rounded-xl text-sm font-semibold transition ${activeTab === tab ? 'bg-surface shadow-soft text-indigo-700' : 'text-slate-600 hover:text-slate-900'}`}>
            {tab === 'lost' ? 'My pet is lost' : 'I found a pet'}
          </button>
        ))}
      </div>

      <div className="bg-surface rounded-3xl shadow-soft p-6 flex-grow animate-fade-in">
        {activeTab === 'lost' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800">Lost Pet Poster</h2>
            <p className="text-slate-500 mt-1 mb-6">Name, breed{pet.microchip ? ', microchip' : ''}{pet.photo ? ' and photo' : ''} come from {pet.name}'s profile. Add where and when they were last seen.</p>
            <form onSubmit={handleGeneratePoster} className="space-y-4">
              <label className="block text-sm font-medium text-slate-700">Last seen (place, date and time)
                <input type="text" value={lastSeen} onChange={e => setLastSeen(e.target.value)} required className={input} placeholder="e.g. Elm Park, Tue 3 Dec around 6pm" />
              </label>
              <label className="block text-sm font-medium text-slate-700">Your phone or email
                <input type="text" value={contactInfo} onChange={e => setContactInfo(e.target.value)} required className={input} />
              </label>
              <label className="block text-sm font-medium text-slate-700">Distinguishing features (optional)
                <input type="text" value={description} onChange={e => setDescription(e.target.value)} className={input} placeholder="e.g. tan with white chest, red collar, shy" />
              </label>
              <label className="block text-sm font-medium text-slate-700">{photo ? 'Use a different photo (optional)' : 'Photo (optional)'}
                <input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; setPhoto(f ? URL.createObjectURL(f) : null); }} className="mt-1.5 block w-full text-sm text-slate-600 file:mr-3 file:h-10 file:px-4 file:rounded-xl file:border-0 file:bg-slate-100 file:font-semibold file:text-slate-800 hover:file:bg-slate-200" />
              </label>
              <button type="submit" className="w-full bg-indigo-600 text-white font-semibold h-12 px-6 rounded-xl hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2">
                <SparklesIcon className="w-5 h-5" />
                <span>Create poster</span>
              </button>
            </form>
            {posterText && (
              <div className="mt-6 space-y-3">
                <div id="printable-poster" className="light-scope mx-auto max-w-md border-4 border-red-600 rounded-lg p-6 text-center bg-white text-slate-800">
                  <p className="text-5xl font-black text-red-600 tracking-wide">{title}</p>
                  {photo && <img src={photo} alt={pet.name} className="mt-4 mx-auto max-h-72 object-contain rounded" />}
                  <pre className="mt-4 text-lg text-slate-800 whitespace-pre-wrap font-sans font-semibold">{body.join('\n')}</pre>
                </div>
                <div className="flex justify-center gap-3">
                  <button onClick={() => window.print()} className="bg-slate-800 text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-700">Print Poster</button>
                  <button onClick={() => navigator.clipboard?.writeText(posterText)} className="bg-slate-100 text-slate-700 font-semibold py-2 px-4 rounded-lg hover:bg-slate-200">Copy Text</button>
                </div>
              </div>
            )}
          </div>
        )}
        {activeTab === 'found' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800">Found a Pet?</h2>
            <p className="text-slate-500 mt-1 mb-6">Here's what to do next, step by step.</p>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
              <h3 className="font-bold mb-2">Recommended Action Plan:</h3>
              <pre className="text-sm text-slate-700 whitespace-pre-wrap font-sans">{FOUND_PET_CHECKLIST}</pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
