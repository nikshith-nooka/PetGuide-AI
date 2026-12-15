// "Add your pet": a short, skippable sequence. Only the name is required; everything else can be filled in
// later on the pet's profile. The answers drive care tips, nutrition defaults and symptom triage (lib/personalize.ts).
import React, { useEffect, useMemo, useState } from 'react';
import type { PetAnalysisDetails } from '../types';
import type { Species } from '../lib/schema';
import { NEEDS, UNKNOWN_BREED, draftProblems, emptyDraft, savePetFromDraft, type OnboardingDraft } from '../lib/onboarding';
import { update } from '../lib/db';
import { toDataUrl } from '../lib/photo';
import { BREEDS } from '../data/breeds';
import { PET_LIBRARY_DATA } from './pet-library-data';
import { PetAnalyzer } from './PetAnalyzer';
import { Button, Field, inputCls, useToast } from './ui';
import { CloseIcon, CameraIcon } from './icons/ActionIcons';
import { ArrowLeftIcon, CheckIcon } from './icons/ShellIcons';
import { PawPrintIcon } from './icons/PawPrintIcon';

const STEPS = ['Name', 'Breed', 'Age', 'Weight', 'Needs', 'Done'] as const;
const SPECIES: { id: Species; label: string; img: string }[] = [
  { id: 'dog', label: 'Dog', img: `${import.meta.env.BASE_URL}media/collage-dog.jpg` },
  { id: 'cat', label: 'Cat', img: `${import.meta.env.BASE_URL}media/collage-cat.jpg` },
  { id: 'other', label: 'Something else', img: `${import.meta.env.BASE_URL}media/collage-rabbit.jpg` },
];

const breedOptions = (s: Species) => s === 'other'
  ? PET_LIBRARY_DATA.filter(p => p.category !== 'Dogs' && p.category !== 'Cats').map(p => p.name)
  : [...new Set([...BREEDS.filter(b => b.species === s).map(b => b.name), ...PET_LIBRARY_DATA.filter(p => p.category === (s === 'dog' ? 'Dogs' : 'Cats')).map(p => p.name)])].sort();

const segment = (on: boolean) => `press min-h-[2.75rem] px-4 rounded-full border text-sm font-semibold ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-surface text-slate-700 hover:border-slate-400'}`;

export const Onboarding: React.FC<{ first: boolean; onDone: () => void; onCancel?: () => void }> = ({ first, onDone, onCancel }) => {
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<OnboardingDraft>(emptyDraft);
  const [photo, setPhoto] = useState<File | null>(null);
  const [scanning, setScanning] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const patch = (p: Partial<OnboardingDraft>) => { setD(x => ({ ...x, ...p })); setErrors({}); };
  const options = useMemo(() => breedOptions(d.species), [d.species]);
  const breed = BREEDS.find(b => b.name.toLowerCase() === d.breed.trim().toLowerCase());
  const name = d.name.trim() || 'your pet';
  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  const next = () => {
    const p = draftProblems(d);
    const here = ({ 0: 'name', 2: 'age', 3: 'weight' } as Record<number, string>)[step];
    if (here && p[here]) { setErrors({ [here]: p[here] }); document.getElementById(`ob-${here}`)?.focus(); return; }
    setStep(s => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo(0, 0);
  };
  const back = () => { setScanning(false); setStep(s => Math.max(0, s - 1)); };
  const skip = (p: Partial<OnboardingDraft>) => { patch(p); setStep(s => s + 1); window.scrollTo(0, 0); };

  const fromPhoto = (det: PetAnalysisDetails, file: File | null) => {
    patch({ breed: det.breed, species: det.species ?? d.species });
    if (file) setPhoto(file);
    setScanning(false);
  };

  const save = async () => {
    setSaving(true);
    try {
      const pet = await savePetFromDraft(d);
      if (photo) await update('pets', pet.id, { photo: await toDataUrl(photo, 400) }).catch(e => console.error('Photo not saved', e));
      toast({ title: `${pet.name} is all set`, detail: 'You can change any of this on their profile.', tone: 'success' });
      onDone();
    } catch (e) {
      toast({ title: 'Couldn\'t save', detail: (e as Error).message, tone: 'warning' });
      setSaving(false);
    }
  };

  const skipBtn = (p: Partial<OnboardingDraft>, label = 'Skip for now') => <Button tone="ghost" onClick={() => skip(p)}>{label}</Button>;

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      <header className="sticky top-0 z-20 bg-canvas/90 backdrop-blur-md">
        <div className="max-w-xl mx-auto px-5 h-16 flex items-center gap-3">
          {step > 0 ? (
            <button onClick={back} className="press w-11 h-11 -ml-2 grid place-items-center rounded-full hover:bg-raised text-slate-700" aria-label="Back"><ArrowLeftIcon className="w-5 h-5" /></button>
          ) : (
            <span className="w-9 h-9 rounded-full bg-peach-400 text-white grid place-items-center" aria-hidden="true"><PawPrintIcon className="w-5 h-5" /></span>
          )}
          <div className="flex-1">
            <p className="text-sm font-semibold text-slate-700">{first ? 'Add your first pet' : 'Add a pet'}</p>
            <div className="mt-1.5 flex gap-1" role="progressbar" aria-label="Progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-valuetext={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
              {STEPS.map((s, i) => <span key={s} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-brand-600' : 'bg-slate-200'}`} />)}
            </div>
          </div>
          {onCancel && <button onClick={onCancel} className="press w-11 h-11 -mr-2 grid place-items-center rounded-full hover:bg-raised text-slate-700" aria-label="Close without saving"><CloseIcon className="w-5 h-5" /></button>}
        </div>
      </header>

      <main key={step} className="flex-1 w-full max-w-xl mx-auto px-5 pt-6 pb-32 animate-page">
        {step === 0 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h" className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-slate-900">Who are we looking after?</h1>
            <p className="mt-2 text-slate-600">Just a name to start. Everything else is optional.</p>
            <form className="mt-8 space-y-8" onSubmit={e => { e.preventDefault(); next(); }}>
              <Field id="ob-name" label="Pet's name" error={errors.name}>
                <input name="pet-name" autoFocus autoComplete="off" className={`${inputCls(!!errors.name)} h-12 text-lg`} value={d.name} onChange={e => patch({ name: e.target.value })} />
              </Field>
              <fieldset>
                <legend className="text-sm font-medium text-slate-700 mb-2">What kind of pet?</legend>
                <div className="grid grid-cols-3 gap-3">
                  {SPECIES.map(s => (
                    <label key={s.id} className={`press relative rounded-2xl overflow-hidden border-2 cursor-pointer has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-brand-500/30 ${d.species === s.id ? 'border-brand-600' : 'border-transparent'}`}>
                      <input type="radio" name="species" value={s.id} checked={d.species === s.id} onChange={() => patch({ species: s.id, breed: '' })} className="sr-only" />
                      <img src={s.img} alt="" className="w-full aspect-square object-cover" />
                      <span className="theme-light absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/70 to-transparent text-white text-sm font-semibold flex items-center gap-1">
                        {d.species === s.id && <CheckIcon className="w-4 h-4" />}{s.label}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
            </form>
          </section>
        )}

        {step === 1 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h" className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-slate-900">What breed is {name}?</h1>
            <p className="mt-2 text-slate-600">Breed tells us typical size, coat care and lifespan. Mixed breeds are welcome.</p>
            <div className="mt-8">
              {scanning ? (
                <PetAnalyzer onAnalysisComplete={fromPhoto} onBack={() => setScanning(false)} />
              ) : (
                <div className="space-y-4">
                  <Field id="ob-breed" label="Breed" hint={d.species === 'other' ? 'For example: Rabbit, Budgerigar, Guinea pig' : 'Start typing to see suggestions'}>
                    <input name="breed" list="ob-breeds" autoComplete="off" className={inputCls()} value={d.breed} onChange={e => patch({ breed: e.target.value })} />
                  </Field>
                  <datalist id="ob-breeds">{options.map(o => <option key={o} value={o} />)}</datalist>
                  {photo && <p className="text-sm text-slate-600 flex items-center gap-2"><CheckIcon className="w-4 h-4 text-green-700" />Photo added. It will be {name}'s profile picture.</p>}
                  {d.species !== 'other' && (
                    <button onClick={() => setScanning(true)} className="press w-full flex items-center gap-4 rounded-2xl border border-slate-200 bg-surface p-4 text-left hover:border-slate-300">
                      <span className="w-12 h-12 shrink-0 rounded-full bg-peach-100 text-peach-700 grid place-items-center"><CameraIcon className="w-6 h-6" /></span>
                      <span>
                        <span className="block font-semibold text-slate-900">Not sure? Find it from a photo</span>
                        <span className="block text-sm text-slate-600">Recognises 37 cat and dog breeds, on this device.</span>
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {step === 2 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h" className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-slate-900">How old is {name}?</h1>
            <p className="mt-2 text-slate-600">Age sets portion sizes and which check-ups we suggest. A rough guess is fine.</p>
            <div className="mt-8 flex flex-wrap gap-2" role="radiogroup" aria-label="How do you know the age?">
              {([['birthday', 'I know the birthday'], ['approx', 'Roughly'], ['unknown', 'Not sure']] as const).map(([m, label]) => (
                <button key={m} role="radio" aria-checked={d.age.mode === m} className={segment(d.age.mode === m)}
                  onClick={() => patch({ age: m === 'birthday' ? { mode: 'birthday', birthDate: '' } : m === 'approx' ? { mode: 'approx', years: 1, months: 0 } : { mode: 'unknown' } })}>
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-6">
              {d.age.mode === 'birthday' && (
                <Field id="ob-age" label="Birthday" error={errors.age}>
                  <input type="date" name="birthday" max={new Date().toISOString().slice(0, 10)} className={inputCls(!!errors.age)} value={d.age.birthDate} onChange={e => patch({ age: { mode: 'birthday', birthDate: e.target.value } })} />
                </Field>
              )}
              {d.age.mode === 'approx' && (() => {
                const a = d.age;
                return (
                  <div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field id="ob-age" label="Years" error={errors.age}>
                        <input type="number" name="years" inputMode="numeric" min={0} max={40} className={inputCls(!!errors.age)} value={a.years} onChange={e => patch({ age: { ...a, years: Number(e.target.value) } })} />
                      </Field>
                      <Field id="ob-months" label="Months">
                        <input type="number" name="months" inputMode="numeric" min={0} max={11} className={inputCls()} value={a.months} onChange={e => patch({ age: { ...a, months: Number(e.target.value) } })} />
                      </Field>
                    </div>
                  </div>
                );
              })()}
              {d.age.mode === 'unknown' && <p className="text-sm text-slate-600">No problem. We'll treat {name} as an adult until you add an age.</p>}
            </div>
          </section>
        )}

        {step === 3 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h" className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-slate-900">What does {name} weigh?</h1>
            <p className="mt-2 text-slate-600">This is the first point on {name}'s weight chart, and the nutrition planner uses it for portions.</p>
            <form className="mt-8 flex items-start gap-3" onSubmit={e => { e.preventDefault(); next(); }}>
              <Field id="ob-weight" label="Weight" error={errors.weight} className="flex-1">
                <input name="weight" inputMode="decimal" autoComplete="off" className={inputCls(!!errors.weight)} value={d.weight} onChange={e => patch({ weight: e.target.value })} />
              </Field>
              <div className="pt-7 flex gap-1" role="radiogroup" aria-label="Unit">
                {(['kg', 'lb'] as const).map(u => <button type="button" key={u} role="radio" aria-checked={d.unit === u} className={segment(d.unit === u)} onClick={() => patch({ unit: u })}>{u}</button>)}
              </div>
            </form>
          </section>
        )}

        {step === 4 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h" className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-slate-900">Anything we should know?</h1>
            <p className="mt-2 text-slate-600">Pick what applies. Your answers shape the care tips on the home screen.</p>
            <div className="mt-8 space-y-7">
              <fieldset>
                <legend className="text-sm font-medium text-slate-700 mb-2">Care needs</legend>
                <div className="flex flex-wrap gap-2">
                  {NEEDS.map(n => {
                    const on = d.needs.includes(n.id);
                    return (
                      <button key={n.id} aria-pressed={on} className={segment(on)} onClick={() => setD(x => ({ ...x, needs: x.needs.includes(n.id) ? x.needs.filter(y => y !== n.id) : [...x.needs, n.id] }))}>
                        {on && <CheckIcon className="inline w-4 h-4 -ml-1 mr-1 align-[-3px]" />}{n.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <fieldset>
                <legend className="text-sm font-medium text-slate-700 mb-2">How active is {name}?</legend>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`How active is ${name}?`}>
                  {([['low', 'Takes it easy'], ['normal', 'Normal'], ['high', 'Very active']] as const).map(([v, l]) => (
                    <button key={v} role="radio" aria-checked={d.activity === v} className={segment(d.activity === v)} onClick={() => patch({ activity: d.activity === v ? '' : v })}>{l}</button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="text-sm font-medium text-slate-700 mb-2">Spayed or neutered?</legend>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Spayed or neutered?">
                  {([['yes', 'Yes'], ['no', 'No']] as const).map(([v, l]) => (
                    <button key={v} role="radio" aria-checked={d.neutered === v} className={segment(d.neutered === v)} onClick={() => patch({ neutered: d.neutered === v ? '' : v })}>{l}</button>
                  ))}
                </div>
              </fieldset>
            </div>
          </section>
        )}

        {step === 5 && (
          <section aria-labelledby="ob-h">
            <h1 id="ob-h" className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-slate-900">Ready to meet {name}</h1>
            <p className="mt-2 text-slate-600">Check the details, then save. You can change anything later.</p>
            <div className="mt-8 rounded-3xl bg-surface border border-slate-200 overflow-hidden">
              <div className="flex items-center gap-4 p-5">
                {photoUrl ? <img src={photoUrl} alt="" className="w-16 h-16 rounded-full object-cover" />
                  : <span className="w-16 h-16 rounded-full bg-peach-200 text-peach-700 font-display text-2xl font-bold grid place-items-center" aria-hidden="true">{d.name.trim().charAt(0).toUpperCase()}</span>}
                <div>
                  <p className="font-display text-2xl font-bold text-slate-900">{d.name.trim()}</p>
                  <p className="text-slate-600">{d.breed.trim() || UNKNOWN_BREED}</p>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-px bg-slate-200 border-t border-slate-200 text-sm">
                {[
                  ['Age', d.age.mode === 'birthday' ? new Date(`${d.age.birthDate}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : d.age.mode === 'approx' ? `About ${d.age.years} y ${d.age.months} m` : 'Not added'],
                  ['Weight', d.weight.trim() ? `${d.weight.trim()} ${d.unit}` : 'Not added'],
                  ['Activity', ({ low: 'Takes it easy', normal: 'Normal', high: 'Very active', '': 'Not added' })[d.activity]],
                  ['Needs', d.needs.length ? `${d.needs.length} selected` : 'None'],
                ].map(([k, v]) => (
                  <div key={k} className="bg-surface px-5 py-3"><dt className="text-slate-500">{k}</dt><dd className="font-semibold text-slate-900 mt-0.5">{v}</dd></div>
                ))}
              </dl>
            </div>
            {breed && (
              <div className="mt-4 rounded-3xl bg-peach-50 border border-peach-200 p-5">
                <p className="font-display text-lg font-semibold text-slate-900">About the {breed.name}</p>
                <p className="mt-1 text-sm text-slate-700">Typical lifespan {breed.lifespan}. {breed.living}</p>
                <p className="mt-2 text-xs text-slate-600">Breed background only. Every pet is different, and your vet knows {name} best.</p>
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="fixed bottom-0 inset-x-0 z-20 bg-canvas/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-xl mx-auto px-5 py-3 flex items-center justify-between gap-3">
          <div>
            {step === 1 && !scanning && skipBtn({ breed: '' }, 'Not sure')}
            {step === 2 && skipBtn({ age: { mode: 'unknown' } })}
            {step === 3 && skipBtn({ weight: '' })}
            {step === 4 && skipBtn({})}
          </div>
          {step < 5
            ? !scanning && <Button onClick={next} className="min-w-[8rem]">Continue</Button>
            : <Button onClick={save} disabled={saving} aria-busy={saving} className="min-w-[8rem]">{saving ? 'Saving…' : `Save ${d.name.trim()}`}</Button>}
        </div>
      </footer>
    </div>
  );
};
