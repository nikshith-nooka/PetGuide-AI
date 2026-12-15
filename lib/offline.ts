// Offline producers: pure functions that return exactly the JSON shapes the original Gemini calls returned
// (see the responseSchemas in the git history of components/*). Used by the UI and by
// scripts/offline_predict.ts for the head-to-head comparison in ml/compare_gemini.py.
import { UrgencyLevel } from '../types.ts';
import type { AnalysisResult, GroomingGuide, NutritionPlan, Pet, PetAnalysisDetails, Prediction, Species, WoundAnalysisResult } from '../types.ts';
import { breedById } from '../data/breeds.ts';
import { PET_LIBRARY_DATA } from '../components/pet-library-data.ts';
import { SKIN_CARE } from '../data/skinCare.ts';
import { GROOMING, type GroomingKey } from '../data/grooming.ts';
import { DISCLAIMER, triage, type SymptomModel } from './symptomModel.ts';
import { cupsText, nutritionPlan, type NutritionInput } from './nutrition.ts';

// ---- Pet analyzer: model class (or manual choice) -> breed profile
export function petProfile(choice: string): PetAnalysisDetails {
  const b = breedById(choice);
  if (b) {
    return { breed: b.name, estimatedAgeSpan: b.lifespan, commonEatingHabits: b.eating, idealLivingConditions: b.living, possibleDiseases: b.predispositions, suggestedFoodItems: b.foods, species: b.species };
  }
  const lib = PET_LIBRARY_DATA.find(p => p.name === choice);
  const species: Species = lib?.category === 'Dogs' ? 'dog' : lib?.category === 'Cats' ? 'cat' : 'other';
  return {
    breed: choice, estimatedAgeSpan: 'Varies by individual', species,
    commonEatingHabits: 'See the care notes below and ask your vet for a species-appropriate diet.',
    idealLivingConditions: lib?.details.careRequirements ?? 'See the Pet Library for care requirements.',
    possibleDiseases: [], suggestedFoodItems: [], notes: lib?.details.temperament,
  };
}

export const analyzePetImage = (predictions: Prediction[]): PetAnalysisDetails => petProfile(predictions[0].label);

// ---- Symptom checker
export const triageSymptoms = (model: SymptomModel, text: string): AnalysisResult => triage(model, text).result;

// ---- Wound / skin scanner
export function analyzeWound(predictions: Prediction[], unsureBelow: number): WoundAnalysisResult {
  const top = predictions[0];
  const pct = Math.round(top.prob * 100);
  const c = SKIN_CARE[top.label];
  if (top.prob < unsureBelow) {
    return {
      issueType: `Uncertain (closest match: ${c.name}, ${pct}%)`,
      urgencyLevel: UrgencyLevel.VetVisitSoon,
      careRecommendations: 'The photo is not a confident match for any skin condition this offline model knows, so please have a vet look at it.\n\n- Keep the area clean and dry and stop your pet licking or scratching it.\n- Take a clear, well-lit photo daily so you can show the vet how it changes.',
      thingsToWatchFor: ['Spreading redness, swelling or discharge', 'Bleeding or an open wound', 'Your pet becoming lethargic or off food'],
      disclaimer: DISCLAIMER,
    };
  }
  return { issueType: `${c.name} (${pct}% match)`, urgencyLevel: c.urgency, careRecommendations: c.care, thingsToWatchFor: c.watch.slice(0, 3), disclaimer: DISCLAIMER };
}

// ---- Nutrition planner
const MEAL_NAMES: Record<number, string[]> = { 2: ['Breakfast', 'Dinner'], 3: ['Breakfast', 'Lunch', 'Dinner'], 4: ['Breakfast', 'Midday', 'Afternoon', 'Dinner'] };

export function buildNutritionPlan(input: NutritionInput): NutritionPlan {
  const p = nutritionPlan(input);
  const food = `Complete & balanced ${input.species === 'dog' ? 'dog' : 'cat'} food (${input.kcalPerCup} kcal per cup)`;
  return {
    dailyCalories: `~${p.dailyKcal} kcal/day`,
    feedingSchedule: `${p.mealsPerDay} measured meals a day, spaced evenly`,
    mealSuggestions: MEAL_NAMES[p.mealsPerDay].map(meal => ({ meal, food, portion: cupsText(p.cupsPerMeal) })),
    healthySnacks: p.healthySnacks.slice(0, 4),
    foodsToAvoid: p.foodsToAvoid,
    generalTips: [
      `Resting energy (RER) = 70 x ${input.goal === 'lose' && input.targetKg ? input.targetKg : input.weightKg} kg^0.75 = ${p.rerKcal} kcal. Daily target = ${p.factor.label} = ${p.dailyKcal} kcal.`,
      `Portions use 90% of the target; keep treats under ~${p.treatKcal} kcal/day.`,
      `Fresh water always: roughly ${p.waterMl} ml a day, more in hot weather.`,
      'Weigh your pet every 2-4 weeks and adjust portions by about 10% if weight drifts. Change foods gradually over 7-10 days.',
    ].join('\n'),
    disclaimer: 'This plan is calculated offline from standard formulas and is not a substitute for professional veterinary advice. Consult a vet for your pet\'s specific dietary needs.',
  };
}

// ---- Grooming guides
export const groomingGuides = (key: GroomingKey): GroomingGuide[] => GROOMING[key];

// ---- Lost & found
export interface PosterOptions { lastSeen: string; markings?: string; phone?: string; email?: string; microchip?: boolean }

/** Lost-pet poster text. Only the contact details the owner chose go on it; it never leaves the device. */
export function lostPetPoster(pet: Pet, o: PosterOptions): string {
  const kind = pet.species === 'other' ? pet.breed : `${pet.breed} ${pet.species}`;
  const contact = [o.phone?.trim() && `call ${o.phone.trim()}`, o.email?.trim() && `email ${o.email.trim()}`].filter(Boolean).join(' or ');
  return [
    `LOST ${pet.species === 'other' ? 'PET' : pet.species.toUpperCase()}`,
    '',
    `Have you seen ${pet.name.toUpperCase()}?`,
    '',
    `${pet.name} is a ${kind}.`,
    o.markings?.trim() ? `Markings: ${o.markings.trim()}` : '',
    `Last seen: ${o.lastSeen.trim()}`,
    o.microchip && pet.microchip ? `Microchipped: ${pet.microchip}. Any vet or shelter can scan for free.` : '',
    '',
    `${pet.name} may be scared - please don't chase. Note where you saw them and get in touch right away.`,
    '',
    contact ? `PLEASE ${contact}` : '',
    'Any sighting helps. Thank you!',
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}

export const FOUND_PET_CHECKLIST = `1. Stay safe: approach slowly and calmly. If the animal is injured, scared or aggressive, keep your distance and call animal control or a local shelter.
2. Contain the pet in a safe, quiet place away from traffic. Offer water. Keep it separate from your own pets.
3. Check for identification: collar tags, rabies tags, or a phone number on the collar.
4. Get it scanned for a microchip - any vet clinic or shelter can do this for free.
5. Report it as found to local shelters, animal control and nearby vet clinics, with a photo and where you found it.
6. Post on local lost-and-found pet groups and neighbourhood apps; keep one identifying detail back to verify the real owner.
7. Put up "Found" posters near where you found the pet.
8. Before handing over, ask the owner for proof (photos, vet records, the detail you held back).
9. If no owner turns up, follow your local rules for stray animals - shelters can advise on holding periods and rehoming.`;
