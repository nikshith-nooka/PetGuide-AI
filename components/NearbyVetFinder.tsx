import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PageHeader, Field, inputCls, Button, Card, Skeleton, useToast } from './ui';
import { CalendarIcon } from './icons/ShellIcons';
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
      setLocationError('This browser can\'t share your location. Enter a city or postcode instead.');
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
          ? 'Location permission was denied. Enter a city or postcode instead.'
          : 'Could not get your location. Enter a city or postcode instead.');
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

  // Appointments are reminders of type 'vet', so they appear in reminders, alerts and on the home screen.
  const appts = useLiveQuery(() => db.t('reminders').where('petId').equals(pet.id).filter(r => r.type === 'vet' && !r.done).sortBy('dueAt'), [pet.id]);
  const [appt, setAppt] = useState({ date: '', time: '09:00', clinic: '', reason: '' });
  const [apptErrors, setApptErrors] = useState<Record<string, string>>({});
  const addAppt = async (e: React.FormEvent) => {
    e.preventDefault();
    const p: Record<string, string> = {};
    const due = appt.date ? new Date(`${appt.date}T${appt.time || '09:00'}`) : null;
    if (!due || Number.isNaN(due.getTime())) p.date = 'Pick the appointment date';
    else if (due.getTime() < Date.now()) p.date = 'Pick a time in the future. Past visits go in Health records.';
    if (!appt.reason.trim()) p.reason = 'Add what the visit is for, like "Annual check-up"';
    setApptErrors(p);
    if (Object.keys(p).length) return;
    try {
      const where = appt.clinic.trim();
      await create('reminders', { petId: pet.id, title: `${appt.reason.trim()}${where ? ` at ${where}` : ''}`.slice(0, 120), type: 'vet', dueAt: due!.toISOString(), repeat: 'none', done: false });
      setAppt({ date: '', time: '09:00', clinic: appt.clinic, reason: '' });
      toast({ title: 'Appointment added', detail: 'You\'ll see it on the home screen and get an alert when it\'s due.', tone: 'success' });
    } catch (err) {
      toast({ title: 'Could not save', detail: err instanceof ValidationError ? err.problems.join('. ') : (err as Error).message, tone: 'warning' });
    }
  };
  const cancelAppt = async (id: string, title: string) => {
    const snap = await remove('reminders', id);
    toast({ title: `Cancelled ${title}`, action: { label: 'Undo', onClick: () => { restore(snap); } } });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-5">
      <PageHeader icon={<VetIcon />} title="Vets and appointments" onBack={onBack} subtitle={`${pet.name}'s vets and upcoming visits, kept on this device.`} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
        <Card className="p-5 sm:p-6" role="region" aria-labelledby="appt-h">
          <h2 id="appt-h" className="font-display text-lg font-semibold text-slate-900">Upcoming appointments</h2>
          {appts === undefined ? <Skeleton className="h-14 mt-4" /> : appts.length === 0 ? (
            <p className="mt-2 text-sm text-slate-600">No appointments booked. Add one below and it shows on the home screen.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {appts.map(a => (
                <li key={a.id} className="flex items-center gap-3 rounded-2xl bg-raised px-4 py-3">
                  <CalendarIcon className="w-5 h-5 text-peach-600 shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-slate-900">{a.title}</span>
                    <span className="block text-xs text-slate-600">{new Date(a.dueAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                  </span>
                  <button onClick={() => cancelAppt(a.id, a.title)} className="h-9 px-3 -mr-1 rounded-full text-sm font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50" aria-label={`Cancel ${a.title}`}>Cancel</button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={addAppt} noValidate className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-2 gap-3">
            <Field id="appt-date" label="Date" error={apptErrors.date}>
              <input type="date" name="appt-date" value={appt.date} min={new Date().toISOString().slice(0, 10)} onChange={e => setAppt({ ...appt, date: e.target.value })} className={inputCls(!!apptErrors.date)} />
            </Field>
            <Field id="appt-time" label="Time">
              <input type="time" name="appt-time" value={appt.time} onChange={e => setAppt({ ...appt, time: e.target.value })} className={inputCls()} />
            </Field>
            <Field id="appt-reason" label="What's it for?" error={apptErrors.reason} className="col-span-2">
              <input name="appt-reason" value={appt.reason} onChange={e => setAppt({ ...appt, reason: e.target.value })} className={inputCls(!!apptErrors.reason)} placeholder="Annual check-up" />
            </Field>
            <Field id="appt-clinic" label="Clinic (optional)" className="col-span-2">
              <input name="appt-clinic" list="appt-clinics" value={appt.clinic} onChange={e => setAppt({ ...appt, clinic: e.target.value })} className={inputCls()} autoComplete="off" />
            </Field>
            <datalist id="appt-clinics">{vets.map(v => <option key={v.id} value={v.name} />)}</datalist>
            <Button type="submit" className="col-span-2">Add appointment</Button>
          </form>
        </Card>

        <Card className="p-5 sm:p-6" role="region" aria-labelledby="vets-h">
          <h2 id="vets-h" className="font-display text-lg font-semibold text-slate-900">Saved vets</h2>
          {vets.length === 0 && <p className="mt-2 text-sm text-slate-600">Save your regular vet and nearest 24-hour clinic so their numbers are here when you're offline.</p>}
          <div className="mt-4 space-y-2">
            {vets.map(vet => (
              <div key={vet.id} className="rounded-2xl bg-raised px-4 py-3">
                <div className="flex justify-between items-start gap-2">
                  <h3 className="font-semibold text-slate-900">{vet.name}</h3>
                  <button onClick={() => removeVet(vet.id, vet.name)} className="h-9 px-3 -mr-2 -mt-1.5 rounded-full text-sm font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50" aria-label={`Remove ${vet.name}`}>Remove</button>
                </div>
                {vet.address && <p className="text-sm text-slate-600 flex items-center gap-2 mt-1"><MapPinIcon className="w-4 h-4 shrink-0 text-slate-500" />{vet.address}</p>}
                {vet.phone && <a href={`tel:${vet.phone.replace(/[^\d+]/g, '')}`} className="text-sm font-semibold text-brand-700 inline-flex items-center gap-2 mt-1 min-h-[2.75rem]"><PhoneIcon className="w-4 h-4 shrink-0" />{vet.phone}</a>}
              </div>
            ))}
          </div>
          <form onSubmit={addVet} className="mt-5 pt-5 border-t border-slate-200 space-y-3" noValidate>
            <Field id="vet-name" label="Clinic name" error={errors.name}>
              <input name="vet-name" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} className={inputCls(!!errors.name)} />
            </Field>
            <Field id="vet-address" label="Address (optional)">
              <input name="vet-address" value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })} className={inputCls()} />
            </Field>
            <Field id="vet-phone" label="Phone (optional)" error={errors.phone} hint="Shown as a call button on emergency alerts.">
              <input name="vet-phone" type="tel" value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })} className={inputCls(!!errors.phone)} />
            </Field>
            <Button type="submit" tone="secondary" className="w-full">Save vet</Button>
          </form>
        </Card>
      </div>

      <Card className="p-5 sm:p-6" role="region" aria-labelledby="find-h">
        <h2 id="find-h" className="font-display text-lg font-semibold text-slate-900">Find a vet nearby</h2>
        <p className="mt-1 text-sm text-slate-600">Opens a map search in a new tab. This part needs internet, since there's no offline clinic directory.</p>
        <form onSubmit={handleManualSearch} className="mt-4 flex flex-col sm:flex-row gap-2">
          <label htmlFor="location-input" className="sr-only">City or postcode</label>
          <input id="location-input" name="location" type="text" value={location} onChange={e => setLocation(e.target.value)} placeholder="City or postcode" className={`${inputCls()} flex-1`} />
          <Button type="submit" disabled={!location.trim()}><SearchIcon className="w-5 h-5" />Search</Button>
          <Button type="button" tone="secondary" onClick={handleFindNearMe} disabled={isLocating}>
            {isLocating ? <span className="w-5 h-5 border-2 border-slate-400/50 border-t-slate-600 rounded-full animate-spin" aria-hidden="true" /> : <GpsIcon className="w-5 h-5" />}
            {isLocating ? 'Finding you…' : 'Near me'}
          </Button>
        </form>
        {locationError && <p className="text-sm text-red-700 mt-3" role="alert">{locationError}</p>}
        {links.length > 0 && (
          <ul className="mt-4 space-y-2 animate-fade-in">
            {links.map(l => (
              <li key={l.uri}>
                <a href={l.uri} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 px-4 py-3 rounded-2xl">
                  <LinkIcon className="w-4 h-4 shrink-0" />{l.title}
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="rounded-2xl p-5 sm:p-6 bg-red-50 border border-red-200" role="region" aria-labelledby="emg-h">
        <h2 id="emg-h" className="font-display text-lg font-semibold text-red-800">On the way to an emergency vet</h2>
        <ol className="mt-3 list-decimal pl-5 space-y-2 text-sm text-red-900">{EMERGENCY_STEPS.map(s => <li key={s}>{s}</li>)}</ol>
      </div>
    </div>
  );
};
