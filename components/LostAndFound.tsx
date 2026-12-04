import React, { useEffect, useState } from 'react';
import { Pet } from '../types';
import { BackIcon } from './icons/ActionIcons';
import { SearchIcon } from './icons/FeatureIcons';
import { SparklesIcon } from './icons/SparklesIcon';
import { FOUND_PET_CHECKLIST, lostPetPoster } from '../lib/offline';

interface LostAndFoundProps {
  pet: Pet;
  onBack: () => void;
}

type ActiveTab = 'lost' | 'found';

const input = 'mt-1 block w-full px-3 py-2 bg-surface border border-slate-300 rounded-md shadow-sm placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500';

export const LostAndFound: React.FC<LostAndFoundProps> = ({ pet, onBack }) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('lost');
  const [lastSeen, setLastSeen] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [posterText, setPosterText] = useState('');

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);

  const handleGeneratePoster = (e: React.FormEvent) => {
    e.preventDefault();
    setPosterText(lostPetPoster(pet, lastSeen.trim(), contactInfo.trim(), description.trim()));
  };

  const [title, ...body] = posterText.split('\n');

  return (
    <div className="w-full max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 flex flex-col min-h-screen">
      <header className="flex items-center justify-between gap-3 mb-8">
        <div className="flex items-center gap-3">
          <SearchIcon className="h-8 w-8 text-indigo-500" />
          <h1 className="text-2xl font-bold text-slate-800">Lost & Found Assistant</h1>
        </div>
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition-colors">
          <BackIcon className="w-4 h-4" />
          Dashboard
        </button>
      </header>

      <div className="mb-6 border-b border-gray-200">
        <ul className="flex flex-wrap -mb-px text-sm font-medium text-center text-gray-500">
          {(['lost', 'found'] as const).map(tab => (
            <li key={tab} className="mr-2">
              <button onClick={() => setActiveTab(tab)} className={`inline-flex items-center justify-center p-4 border-b-2 rounded-t-lg ${activeTab === tab ? 'text-indigo-600 border-indigo-600' : 'border-transparent hover:text-gray-600 hover:border-gray-300'}`}>
                {tab === 'lost' ? 'Report a Lost Pet' : 'I Found a Pet'}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="bg-surface rounded-2xl shadow-lg p-6 flex-grow animate-fade-in">
        {activeTab === 'lost' && (
          <div>
            <h2 className="text-xl font-bold text-slate-800">Lost Pet Poster</h2>
            <p className="text-slate-500 mt-1 mb-6">Fill in the details to build a printable poster for {pet.name}.</p>
            <form onSubmit={handleGeneratePoster} className="space-y-4">
              <label className="block text-sm font-medium text-gray-700">Last Seen (place, date and time)
                <input type="text" value={lastSeen} onChange={e => setLastSeen(e.target.value)} required className={input} placeholder="e.g. Elm Park, Tue 3 Dec around 6pm" />
              </label>
              <label className="block text-sm font-medium text-gray-700">Your Contact Info (Phone/Email)
                <input type="text" value={contactInfo} onChange={e => setContactInfo(e.target.value)} required className={input} />
              </label>
              <label className="block text-sm font-medium text-gray-700">Distinguishing features (optional)
                <input type="text" value={description} onChange={e => setDescription(e.target.value)} className={input} placeholder="e.g. tan with white chest, red collar, shy" />
              </label>
              <label className="block text-sm font-medium text-gray-700">Photo (optional)
                <input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; setPhoto(f ? URL.createObjectURL(f) : null); }} className="mt-1 block w-full text-sm" />
              </label>
              <button type="submit" className="w-full bg-indigo-600 text-white font-semibold py-2 px-6 rounded-lg hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2">
                <SparklesIcon className="w-5 h-5" />
                <span>Create Poster</span>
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
