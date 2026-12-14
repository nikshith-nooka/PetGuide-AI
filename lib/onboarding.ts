// Onboarding: the "add your pet" answers and how they become a pet record. Everything except the name is
// optional and can be changed later on the pet's profile.
import { create, logActivity, setSetting, type Input } from './db.ts';
import type { PetRec, Species } from './schema.ts';
import { BREEDS } from '../data/breeds.ts';

/** Care needs offered in onboarding and on the profile. The ids are stored on the pet. */
export const NEEDS = [
  { id: 'weight', label: 'Weight control' },
  { id: 'stomach', label: 'Sensitive stomach' },
  { id: 'skin', label: 'Itchy skin or allergies' },
  { id: 'joints', label: 'Stiff or sore joints' },
  { id: 'teeth', label: 'Dental care' },
  { id: 'anxiety', label: 'Nervous or anxious' },
  { id: 'meds', label: 'Takes regular medicine' },
] as const;
export type NeedId = (typeof NEEDS)[number]['id'];
export const needLabel = (id: string) => NEEDS.find(n => n.id === id)?.label ?? id;

export const UNKNOWN_BREED = 'Mixed or unknown breed';

export interface OnboardingDraft {
  name: string;
  species: Species;
  breed: string; // '' = not sure
  age: { mode: 'birthday'; birthDate: string } | { mode: 'approx'; years: number; months: number } | { mode: 'unknown' };
  weight: string; // as typed
  unit: 'kg' | 'lb';
  neutered: '' | 'yes' | 'no';
  activity: '' | 'low' | 'normal' | 'high';
  needs: string[];
}

export const emptyDraft = (): OnboardingDraft => ({
  name: '', species: 'dog', breed: '', age: { mode: 'unknown' }, weight: '', unit: 'kg', neutered: '', activity: '', needs: [],
});

const pad = (n: number) => String(n).padStart(2, '0');
const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "About 3 years 2 months" -> an estimated birthday that many months before `now` (day clamped to the month's end). */
export function birthDateFromAge(years: number, months: number, now = new Date()): string | undefined {
  const total = Math.round(years) * 12 + Math.round(months);
  if (!Number.isFinite(total) || total < 0 || total > 40 * 12) return undefined;
  const y = now.getFullYear(), m = now.getMonth() - total;
  const last = new Date(y, m + 1, 0).getDate();
  return localDay(new Date(y, m, Math.min(now.getDate(), last)));
}

/** Weight in kg, rounded to 0.01, or undefined if blank or not a positive number. */
export function weightKg(d: Pick<OnboardingDraft, 'weight' | 'unit'>): number | undefined {
  const v = parseFloat(d.weight.replace(',', '.'));
  if (!d.weight.trim() || !Number.isFinite(v) || v <= 0) return undefined;
  return Math.round((d.unit === 'lb' ? v * 0.45359237 : v) * 100) / 100;
}

/** Field errors for the onboarding steps (empty = valid). */
export function draftProblems(d: OnboardingDraft, now = new Date()): Record<string, string> {
  const p: Record<string, string> = {};
  if (!d.name.trim()) p.name = 'Add a name so we know who we\'re looking after';
  else if (d.name.trim().length > 40) p.name = 'Use up to 40 characters';
  if (d.age.mode === 'birthday' && (!d.age.birthDate || d.age.birthDate > localDay(now))) p.age = 'Pick a birthday that isn\'t in the future';
  if (d.age.mode === 'approx' && birthDateFromAge(d.age.years, d.age.months, now) === undefined) p.age = 'Enter an age between 0 and 40 years';
  if (d.weight.trim()) {
    const kg = weightKg(d);
    if (kg === undefined || kg >= 200) p.weight = 'Enter a weight above 0 and under 200 kg (440 lb)';
  }
  return p;
}

/** The pet record for a finished draft. Breed facts (typical lifespan) come from the built-in breed list. */
export function petFromDraft(d: OnboardingDraft, now = new Date()): Input<'pets'> {
  const breed = d.breed.trim() || UNKNOWN_BREED;
  const known = BREEDS.find(b => b.name.toLowerCase() === breed.toLowerCase());
  const birthDate = d.age.mode === 'birthday' ? d.age.birthDate : d.age.mode === 'approx' ? birthDateFromAge(d.age.years, d.age.months, now) : undefined;
  const pet: Input<'pets'> = {
    name: d.name.trim(), species: d.species, breed: known?.name ?? breed, allergies: [], conditions: [],
    needs: [...new Set(d.needs)],
  };
  if (known) pet.lifespan = known.lifespan;
  if (birthDate) pet.birthDate = birthDate;
  if (d.neutered) pet.neutered = d.neutered === 'yes';
  if (d.activity) pet.activity = d.activity;
  return pet;
}

/** Saves the pet (and its first weigh-in), makes it the current pet and logs it. */
export async function savePetFromDraft(d: OnboardingDraft, now = new Date()): Promise<PetRec> {
  const problems = draftProblems(d, now);
  if (Object.keys(problems).length) throw new Error(Object.values(problems).join('. '));
  const pet = await create('pets', petFromDraft(d, now));
  const kg = weightKg(d);
  if (kg !== undefined) await create('weights', { petId: pet.id, date: localDay(now), kg });
  await setSetting('currentPetId', pet.id);
  await logActivity('Profile', `Added ${pet.name}${pet.breed === UNKNOWN_BREED ? '' : `, ${pet.breed}`}`, pet.id);
  return pet;
}
