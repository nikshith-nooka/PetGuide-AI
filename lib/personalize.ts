// Personalisation from the pet profile: care recommendations, nutrition planner defaults and symptom-triage
// context. Pure functions over the records, so `npm run check` tests them with fixed dates.
// Recommendations are general care routines, never a diagnosis.
import type { FeatureView } from '../types.ts';
import type { PetRec } from './schema.ts';
import { lifeStageOf } from './schema.ts';
import type { Activity, Goal, LifeStage } from './nutrition.ts';
import type { TriageContext } from './symptomModel.ts';
import { BREEDS } from '../data/breeds.ts';

export interface CareFacts {
  hasWeight: boolean;
  daysSinceWeight?: number;
  hasVet: boolean;
  vaccinations: number;
  medications: number;
}

export interface Tip { id: string; title: string; body: string; view: FeatureView; action: string }

/** Up to `max` recommendations, most useful first. */
export function careTips(pet: PetRec, f: CareFacts, now = new Date(), max = 4): Tip[] {
  const n = pet.name;
  const stage = lifeStageOf(pet.species, pet.birthDate, now);
  const needs = new Set(pet.needs ?? []);
  const young = stage === 'young' || stage === 'growing';
  const baby = pet.species === 'cat' ? 'kitten' : pet.species === 'dog' ? 'puppy' : 'young pet';
  const tips: Tip[] = [];
  const add = (t: Tip) => tips.push(t);

  if (needs.has('meds') && f.medications === 0) add({ id: 'meds', title: `Add ${n}'s medicine`, body: 'Enter the dose times and PetGuide reminds you while it is open, so no dose is missed.', view: 'health_log', action: 'Add medicine' });
  if (young && f.vaccinations === 0) add({ id: 'young-vax', title: `${n}'s first vaccinations`, body: `A ${baby} usually has a course of vaccinations a few weeks apart. Add each one with its next due date to get a reminder.`, view: 'health_log', action: 'Add a vaccination' });
  if (!f.hasWeight) add({ id: 'weigh', title: `Log ${n}'s weight`, body: 'One weigh-in lets the nutrition planner work out portions, and a monthly one shows changes early.', view: 'pet_profile', action: 'Log weight' });
  else if ((f.daysSinceWeight ?? 0) > 30) add({ id: 'reweigh', title: `Time for a weigh-in`, body: `${n}'s last weight is ${f.daysSinceWeight} days old. A monthly weigh-in shows changes early.`, view: 'pet_profile', action: 'Log weight' });
  if (needs.has('weight')) add({ id: 'weight', title: 'A plan for a healthy weight', body: `The nutrition planner can work out daily calories for a target weight. Agree the target with your vet first.`, view: 'nutrition', action: 'Plan meals' });
  if (stage === 'senior') add({ id: 'senior', title: `Check-ups for an older ${pet.species === 'other' ? 'pet' : pet.species}`, body: 'Many vets suggest a check-up every six months for older pets. Save your vet and add the next appointment as a reminder.', view: 'vet_finder', action: 'Vets and appointments' });
  if (young && pet.species !== 'other') add({ id: 'young-food', title: `Feeding a growing ${baby}`, body: `Growing ${baby}s need more meals a day than adults. The planner sets portions for ${n}'s age.`, view: 'nutrition', action: 'Plan meals' });
  if (needs.has('stomach')) add({ id: 'stomach', title: 'Go slowly with new food', body: 'Mix new food in over 7 to 10 days. If vomiting or diarrhoea lasts more than a day, or there is blood, see a vet.', view: 'checker', action: 'Check symptoms' });
  if (needs.has('skin')) add({ id: 'skin', title: 'Keep an eye on the itch', body: 'Check the coat for fleas each week, and take a photo of any sore spot so you can show your vet how it changes.', view: 'wound_scanner', action: 'Scan skin' });
  if (needs.has('joints')) add({ id: 'joints', title: 'Gentle on the joints', body: 'Short, regular walks and a non-slip floor help. Limping that lasts more than a day or two is worth a vet visit.', view: 'checker', action: 'Check symptoms' });
  if (needs.has('teeth')) add({ id: 'teeth', title: 'Look after those teeth', body: 'Daily brushing with a pet toothpaste is the best home care. Bad breath or red gums are worth showing your vet.', view: 'grooming', action: 'Grooming guides' });
  if (needs.has('anxiety')) add({ id: 'anxiety', title: 'Help for a nervous pet', body: 'A quiet safe space and short, positive training sessions help. The care notes cover settling and training.', view: 'chatbot', action: 'Ask the assistant' });
  if (!f.hasVet) add({ id: 'vet', title: 'Save your vet\'s number', body: 'Saved clinics work offline, and the emergency banner shows a call button for them.', view: 'vet_finder', action: 'Save a vet' });
  const breed = BREEDS.find(b => b.name === pet.breed);
  if (breed) add({ id: 'breed', title: `Worth knowing about the ${breed.name}`, body: `Problems seen more often in this breed include ${breed.predispositions.slice(0, 2).join(' and ').toLowerCase()}. This is breed background, not a diagnosis of ${n}.`, view: 'pet_profile', action: 'Breed details' });
  if (f.vaccinations === 0 && !young) add({ id: 'vax', title: 'Add vaccination records', body: 'Add each vaccination with its next due date and you\'ll get a reminder two weeks before.', view: 'health_log', action: 'Add a vaccination' });

  return tips.slice(0, max);
}

/** Nutrition planner starting values from the profile; the owner can change any of them. */
export function nutritionDefaults(pet: PetRec, latestKg: number | undefined, now = new Date()): {
  species: 'dog' | 'cat'; weightKg?: number; lifeStage: LifeStage; neutered: boolean; activity: Activity; goal: Goal;
} {
  return {
    species: pet.species === 'cat' ? 'cat' : 'dog',
    weightKg: latestKg,
    lifeStage: lifeStageOf(pet.species, pet.birthDate, now) ?? 'adult',
    neutered: pet.neutered ?? true,
    activity: pet.activity ?? 'normal',
    goal: pet.needs?.includes('weight') ? 'lose' : 'maintain',
  };
}

/** What the symptom checker should know about the pet. */
export const triageContext = (pet: PetRec, now = new Date()): TriageContext => ({ lifeStage: lifeStageOf(pet.species, pet.birthDate, now) });
