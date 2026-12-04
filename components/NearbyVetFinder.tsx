import React, { useState } from 'react';
import { Pet, Vet } from '../types';
import { BackIcon } from './icons/ActionIcons';
import { VetIcon, SearchIcon } from './icons/FeatureIcons';
import { MapPinIcon, PhoneIcon, LinkIcon, GpsIcon } from './icons/InfoIcons';
import { load, save } from '../lib/store';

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
  const [vets, setVets] = useState<Vet[]>(() => load<Vet[]>('vets', []));
  const [draft, setDraft] = useState<Vet>({ name: '', address: '', phone: '' });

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

  const addVet = (e: React.FormEvent) => {
    e.preventDefault();
    const v: Vet = { name: draft.name.trim(), ...(draft.address?.trim() && { address: draft.address.trim() }), ...(draft.phone?.trim() && { phone: draft.phone.trim() }) };
    const next = [...vets, v];
    setVets(next);
    save('vets', next);
    setDraft({ name: '', address: '', phone: '' });
  };
  const removeVet = (i: number) => {
    const next = vets.filter((_, j) => j !== i);
    setVets(next);
    save('vets', next);
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 flex flex-col min-h-screen">
      <header className="flex items-center justify-between gap-3 mb-8">
        <div className="flex items-center gap-3">
          <VetIcon className="h-8 w-8 text-indigo-500" />
          <h1 className="text-2xl font-bold text-slate-800">Nearby Vet Finder</h1>
        </div>
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition-colors">
          <BackIcon className="w-4 h-4" />
          Dashboard
        </button>
      </header>

      <p className="mb-4 text-sm bg-sky-50 border border-sky-200 text-sky-800 rounded-lg p-3">
        This is the one feature that needs internet: the app has no offline clinic directory, so it opens a map search for you. Your saved vets below work offline.
      </p>

      <div className="bg-surface rounded-2xl shadow-lg p-6 mb-6 border">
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
          <button type="submit" disabled={!location.trim()} className="w-full sm:w-auto bg-indigo-600 text-white font-semibold py-2 px-6 rounded-lg hover:bg-indigo-700 disabled:bg-indigo-400 transition-colors flex items-center justify-center gap-2">
            <SearchIcon className="w-5 h-5" />
            <span>Search</span>
          </button>
        </form>
        <div className="relative flex py-4 items-center">
          <div className="flex-grow border-t border-gray-200" />
          <span className="flex-shrink mx-4 text-gray-400 text-xs uppercase">Or</span>
          <div className="flex-grow border-t border-gray-200" />
        </div>
        <button onClick={handleFindNearMe} disabled={isLocating} className="w-full bg-slate-100 text-slate-700 font-semibold py-2 px-6 rounded-lg hover:bg-slate-200 border border-slate-200 disabled:text-slate-400 transition-colors flex items-center justify-center gap-2">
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
        <div className="bg-surface rounded-2xl shadow-lg p-6 border">
          <h2 className="font-bold text-slate-800 mb-3">{pet.name}'s saved vets</h2>
          {vets.length === 0 && <p className="text-sm text-slate-500 mb-3">Save your regular vet and nearest 24-hour clinic so they're here when you're offline.</p>}
          <div className="space-y-3 mb-4">
            {vets.map((vet, i) => (
              <div key={i} className="rounded-lg p-3 border border-slate-200">
                <div className="flex justify-between">
                  <h3 className="font-bold text-slate-800">{vet.name}</h3>
                  <button onClick={() => removeVet(i)} className="text-xs text-slate-400 hover:text-red-600">Remove</button>
                </div>
                {vet.address && <p className="text-sm text-slate-600 flex items-center gap-2 mt-1"><MapPinIcon className="w-4 h-4 shrink-0 text-slate-500" />{vet.address}</p>}
                {vet.phone && <a href={`tel:${vet.phone.replace(/[^\d+]/g, '')}`} className="text-sm text-indigo-600 flex items-center gap-2 mt-1"><PhoneIcon className="w-4 h-4 shrink-0" />{vet.phone}</a>}
              </div>
            ))}
          </div>
          <form onSubmit={addVet} className="space-y-2">
            <input required value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="Clinic name" className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
            <input value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })} placeholder="Address (optional)" className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
            <input value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })} placeholder="Phone (optional)" className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
            <button type="submit" className="w-full bg-slate-800 text-white text-sm font-semibold py-2 rounded-lg hover:bg-slate-700">Save vet</button>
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
