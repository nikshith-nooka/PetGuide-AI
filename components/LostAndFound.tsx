import React, { useEffect, useState } from 'react';
import { PageHeader, Button, Card, Field, inputCls, useToast } from './ui';
import { Pet } from '../types';
import { SearchIcon } from './icons/FeatureIcons';
import { SparklesIcon } from './icons/SparklesIcon';
import { FOUND_PET_CHECKLIST, lostPetPoster } from '../lib/offline';

interface LostAndFoundProps {
  pet: Pet;
  onBack: () => void;
}

type ActiveTab = 'lost' | 'found';

export const LostAndFound: React.FC<LostAndFoundProps> = ({ pet, onBack }) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('lost');
  const [lastSeen, setLastSeen] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [description, setDescription] = useState('');
  // Prefilled from the profile photo; a new upload replaces it for this poster only.
  const [photo, setPhoto] = useState<string | null>(pet.photo ?? null);
  const [posterText, setPosterText] = useState('');
  const toast = useToast();

  // A cancelled file picker gives no file: keep the photo already on the poster.
  const pickPhoto = (f?: File) => { if (f) setPhoto(URL.createObjectURL(f)); };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(posterText);
      toast({ title: 'Poster text copied', detail: 'Paste it into a message or a local group post.', tone: 'success' });
    } catch {
      toast({ title: 'Couldn\'t copy', detail: 'Select the poster text and copy it by hand.', tone: 'warning' });
    }
  };

  useEffect(() => () => { if (photo?.startsWith('blob:')) URL.revokeObjectURL(photo); }, [photo]);

  const handleGeneratePoster = (e: React.FormEvent) => {
    e.preventDefault();
    setPosterText(lostPetPoster(pet, lastSeen.trim(), contactInfo.trim(), description.trim()));
  };

  const [title, ...body] = posterText.split('\n');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <PageHeader icon={<SearchIcon />} title="Lost and found" onBack={onBack} subtitle="A printable poster if your pet is missing, and what to do if you find one." />

      <div className="inline-flex p-1 rounded-full bg-raised border border-slate-200 mb-6" role="tablist" aria-label="Lost or found">
        {(['lost', 'found'] as const).map(tab => (
          <button key={tab} role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)}
            className={`press h-10 px-5 rounded-full text-sm font-semibold ${activeTab === tab ? 'bg-surface text-slate-900 shadow-lift' : 'text-slate-600 hover:text-slate-900'}`}>
            {tab === 'lost' ? 'My pet is lost' : 'I found a pet'}
          </button>
        ))}
      </div>

      <Card className="p-5 sm:p-6">
        {activeTab === 'lost' && (
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">Lost pet poster</h2>
            <p className="text-slate-600 mt-1 mb-6">Name, breed{pet.microchip ? ', microchip' : ''}{pet.photo ? ' and photo' : ''} come from {pet.name}'s profile. Add where and when they were last seen.</p>
            <form onSubmit={handleGeneratePoster} className="space-y-4">
              <Field id="lf-seen" label="Last seen (place, date and time)">
                <input name="last-seen" type="text" value={lastSeen} onChange={e => setLastSeen(e.target.value)} required className={inputCls()} placeholder="Elm Park, Tue 3 Dec around 6pm" />
              </Field>
              <Field id="lf-contact" label="Your phone or email">
                <input name="contact" type="text" value={contactInfo} onChange={e => setContactInfo(e.target.value)} required className={inputCls()} />
              </Field>
              <Field id="lf-desc" label="Distinguishing features (optional)">
                <input name="features" type="text" value={description} onChange={e => setDescription(e.target.value)} className={inputCls()} placeholder="Tan with a white chest, red collar, shy" />
              </Field>
              <Field id="lf-photo" label={photo ? 'Use a different photo (optional)' : 'Photo (optional)'}>
                <input name="photo" type="file" accept="image/*" onChange={e => pickPhoto(e.target.files?.[0])} className="block w-full text-sm text-slate-600 file:mr-3 file:h-10 file:px-4 file:rounded-full file:border-0 file:bg-raised file:font-semibold file:text-slate-800 hover:file:bg-slate-200" />
              </Field>
              <Button type="submit" className="w-full sm:w-auto"><SparklesIcon className="w-5 h-5" />Create poster</Button>
            </form>
            {posterText && (
              <div className="mt-6 space-y-3">
                <div id="printable-poster" className="theme-light mx-auto max-w-md border-4 border-red-600 rounded-lg p-6 text-center bg-white text-slate-800">
                  <p className="text-5xl font-black text-red-600 tracking-wide">{title}</p>
                  {photo && <img src={photo} alt={pet.name} className="mt-4 mx-auto max-h-72 object-contain rounded" />}
                  <pre className="mt-4 text-lg text-slate-800 whitespace-pre-wrap font-sans font-semibold">{body.join('\n')}</pre>
                </div>
                <div className="flex justify-center gap-2">
                  <Button onClick={() => window.print()}>Print poster</Button>
                  <Button tone="secondary" onClick={copy}>Copy text</Button>
                </div>
              </div>
            )}
          </div>
        )}
        {activeTab === 'found' && (
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">Found a pet?</h2>
            <p className="text-slate-600 mt-1 mb-6">What to do next, step by step.</p>
            <div className="p-4 bg-raised rounded-2xl">
              <pre className="text-sm text-slate-700 whitespace-pre-wrap font-sans">{FOUND_PET_CHECKLIST}</pre>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
