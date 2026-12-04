import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader, Field, inputCls, Button, useToast } from './ui';
import { Pet } from '../types';
import { VetIcon, SearchIcon } from './icons/FeatureIcons';
import { MapPinIcon, PhoneIcon, LinkIcon, GpsIcon } from './icons/InfoIcons';
import { create, db, remove, restore } from '../lib/db';
import { ValidationError } from '../lib/schema';

interface NearbyVetFinderProps {
  pet: Pet;
  onBack: () => void;
}

// There is no offline database of clinics, so this builds keyless map-search links (they need internet to open).
function mapLinks(query: string, coords?: { lat: number; lon: number }) {
  if (coords) {
    const { lat, lon } = coords;
    return [
      { title: 'OpenStreetMap: veterinary clinics near you', uri: `https://www.openstreetmap.org/search?query=veterinary&lat=${lat}&lon=${lon}#map=14/${lat}/${lon}` },
      { title: 'Google Maps: vets near you', uri: `https://www.google.com/maps/search/veterinarian/@${lat},${lon},14z` },
      { title: 'Google Maps: 24-hour emergency vets near you', uri: `https://www.google.com/maps/search/24+hour+emergency+vet/@${lat},${lon},12z` },
    ];
  }
  const q = encodeURIComponent(query);
  return [
    { title: `OpenStreetMap: veterinary clinics in ${query}`, uri: `https://www.openstreetmap.org/search?query=veterinary%20${q}` },
    { title: `Google Maps: vets in ${query}`, uri: `https://www.google.com/maps/search/?api=1&query=veterinarian+${q}` },
    { title: `Google Maps: 24-hour emergency vets in ${query}`, uri: `https://www.google.com/maps/search/?api=1&query=24+hour+emergency+vet+${q}` },
  ];
}

const EMERGENCY_STEPS = [
  'Call ahead so the clinic can prepare and confirm they can see you.',
  'Keep your pet warm, quiet and still; muzzle a dog in pain only if it is breathing normally.',
  'Apply firm pressure with a clean cloth to any bleeding.',
  'If poisoning is suspected, bring the packaging - don\'t induce vomiting unless a vet tells you to.',
  'Transport small pets in a carrier and larger dogs on a blanket used as a stretcher.',
];

export const NearbyVetFinder: React.FC<NearbyVetFinderProps> = ({ pet, onBack }) => {
  const [location, setLocation] = useState('');
  const [links, setLinks] = useState<{ title: string; uri: string }[]>([]);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  // Vets saved for this pet, plus clinics saved before pets had their own (no petId).
  const vets = useLiveQuery(() => db.t('vets').filter(v => !v.petId || v.petId === pet.id).toArray(), [pet.id]) ?? [];
  const [draft, setDraft] = useState({ name: '', address: '', phone: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const toast = useToast();

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (location.trim()) setLinks(mapLinks(location.trim()));
  };

  const handleFindNearMe = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      return;
    }
    setIsLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setIsLocating(false);
        setLinks(mapLinks('', { lat: +pos.coords.latitude.toFixed(5), lon: +pos.coords.longitude.toFixed(5) }));
      },
      err => {
        setIsLocating(false);
        setLocationError(err.code === err.PERMISSION_DENIED
          ? 'Location permission was denied. Enter a city or zip code instead.'
          : 'Could not get your location. Enter a city or zip code instead.');
      },
      { timeout: 10000 },
    );
  };

  const addVet = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await create('vets', { name: draft.name.trim(), petId: pet.id, ...(draft.address.trim() && { address: draft.address.trim() }), ...(draft.phone.trim() && { phone: draft.phone.trim() }) });
      setDraft({ name: '', address: '', phone: '' });
      setErrors({});
      toast({ title: 'Vet saved', tone: 'success' });
    } catch (err) {
      if (err instanceof ValidationError) setErrors(err.fields);
      else toast({ title: 'Could not save', detail: (err as Error).message, tone: 'warning' });
    }
  };
  const removeVet = async (id: string, name: string) => {
    const snap = await remove('vets', id);
    toast({ title: `Removed ${name}`, action: { label: 'Undo', onClick: () => { restore(snap); } } });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <PageHeader icon={<VetIcon />} tile="bg-amber-100 text-amber-700" title="Vet Finder" onBack={onBack} subtitle="Find clinics near you and keep your vet's details handy." />

      <p className="mb-4 text-sm bg-sky-50 border border-sky-200 text-sky-800 rounded-lg p-3">
        This is the one feature that needs internet: the app has no offline clinic directory, so it opens a map search for you. Your saved vets below work offline.
      </p>

      <div className="bg-surface rounded-3xl shadow-soft p-6 mb-6 border">
        <form onSubmit={handleManualSearch} className="flex flex-col sm:flex-row items-center gap-3">
          <label htmlFor="location-input" className="sr-only">Your Location</label>
          <input
            id="location-input"
            type="text"
            value={location}
            onChange={e => setLocation(e.target.value)}
            placeholder="Enter your City or Zip Code"
            className="flex-grow w-full px-4 py-2 bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-surface transition"
          />
          <button type="submit" disabled={!location.trim()} className="w-full sm:w-auto bg-indigo-600 text-white font-semibold h-12 px-6 rounded-xl hover:bg-indigo-700 disabled:bg-indigo-400 transition-colors flex items-center justify-center gap-2">
            <SearchIcon className="w-5 h-5" />
            <span>Search</span>
          </button>
        </form>
        <div className="relative flex py-4 items-center">
          <div className="flex-grow border-t border-gray-200" />
          <span className="flex-shrink mx-4 text-gray-400 text-xs uppercase">Or</span>
          <div className="flex-grow border-t border-gray-200" />
        </div>
        <button onClick={handleFindNearMe} disabled={isLocating} className="w-full bg-slate-100 text-slate-700 font-semibold h-12 px-6 rounded-xl hover:bg-slate-200 border border-slate-200 disabled:text-slate-400 transition-colors flex items-center justify-center gap-2">
          {isLocating ? <div className="w-5 h-5 border-2 border-slate-400/50 border-t-slate-500 rounded-full animate-spin" /> : <GpsIcon className="w-5 h-5" />}
          <span>{isLocating ? 'Getting Location...' : 'Find Vets Near Me'}</span>
        </button>
        {locationError && <p className="text-red-500 text-sm mt-3 text-center">{locationError}</p>}
        {links.length > 0 && (
          <div className="mt-6 space-y-2 animate-fade-in">
            {links.map(l => (
              <a key={l.uri} href={l.uri} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-indigo-600 hover:text-indigo-800 bg-indigo-50 p-3 rounded-lg transition-colors">
                <LinkIcon className="w-4 h-4 shrink-0" />
                <span>{l.title}</span>
              </a>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-surface rounded-3xl shadow-soft p-6 border">
          <h2 className="font-bold text-slate-800 mb-3">{pet.name}'s saved vets</h2>
          {vets.length === 0 && <p className="text-sm text-slate-500 mb-3">Save your regular vet and nearest 24-hour clinic so they're here when you're offline.</p>}
          <div className="space-y-3 mb-4">
            {vets.map(vet => (
              <div key={vet.id} className="rounded-2xl p-3 border border-slate-200 animate-rise">
                <div className="flex justify-between items-start gap-2">
                  <h3 className="font-bold text-slate-800">{vet.name}</h3>
                  <button onClick={() => removeVet(vet.id, vet.name)} className="h-9 px-3 -mr-1 -mt-1 rounded-lg text-sm text-slate-500 hover:text-red-700 hover:bg-red-50" aria-label={`Remove ${vet.name}`}>Remove</button>
                </div>
                {vet.address && <p className="text-sm text-slate-600 flex items-center gap-2 mt-1"><MapPinIcon className="w-4 h-4 shrink-0 text-slate-500" />{vet.address}</p>}
                {vet.phone && <a href={`tel:${vet.phone.replace(/[^\d+]/g, '')}`} className="text-sm text-indigo-600 flex items-center gap-2 mt-1"><PhoneIcon className="w-4 h-4 shrink-0" />{vet.phone}</a>}
              </div>
            ))}
          </div>
          <form onSubmit={addVet} className="space-y-3" noValidate>
            <Field id="vet-name" label="Clinic name" error={errors.name}>
              <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} className={inputCls(!!errors.name)} placeholder="e.g. Riverside Animal Hospital" />
            </Field>
            <Field id="vet-address" label="Address (optional)">
              <input value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })} className={inputCls()} />
            </Field>
            <Field id="vet-phone" label="Phone (optional)" error={errors.phone} hint="Shown on the emergency banner as a call button.">
              <input type="tel" value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })} className={inputCls(!!errors.phone)} />
            </Field>
            <Button type="submit" className="w-full">Save vet</Button>
          </form>
        </div>
        <div className="bg-red-50 rounded-2xl p-6 border border-red-200">
          <h2 className="font-bold text-red-800 mb-3">On the way to an emergency vet</h2>
          <ol className="list-decimal list-inside space-y-2 text-sm text-red-900">{EMERGENCY_STEPS.map(s => <li key={s}>{s}</li>)}</ol>
        </div>
      </div>
    </div>
  );
};
