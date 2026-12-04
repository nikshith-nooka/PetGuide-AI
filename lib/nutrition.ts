// Energy needs from the standard veterinary formulas: RER = 70 * kg^0.75, MER = RER * life-stage factor.
// Factors follow the commonly used WSAVA/AAHA tables. Pure TS (no imports) so `npm run check` can test it.

export type LifeStage = 'young' | 'growing' | 'adult' | 'senior'; // young = puppy < 4 months / kitten
export type Activity = 'low' | 'normal' | 'high';
export type Goal = 'maintain' | 'lose';

export interface NutritionInput {
  species: 'dog' | 'cat';
  weightKg: number;
  targetKg?: number; // used when goal = lose
  lifeStage: LifeStage;
  neutered: boolean;
  activity: Activity;
  goal: Goal;
  kcalPerCup: number;
}

export const DEFAULT_KCAL_PER_CUP = { dog: 350, cat: 450 }; // typical dry food; the bag label is better

export const rer = (kg: number) => 70 * Math.pow(kg, 0.75);

export function factor(i: NutritionInput): { value: number; label: string } {
  if (i.species === 'dog') {
    if (i.lifeStage === 'young') return { value: 3.0, label: 'Puppy under 4 months (3.0 x RER)' };
    if (i.lifeStage === 'growing') return { value: 2.0, label: 'Puppy 4-12 months (2.0 x RER)' };
    if (i.goal === 'lose') return { value: 1.0, label: 'Weight loss (1.0 x RER at target weight)' };
    if (i.lifeStage === 'senior') return { value: 1.4, label: 'Senior dog (1.4 x RER)' };
    if (i.activity === 'low') return { value: 1.4, label: 'Inactive adult dog (1.4 x RER)' };
    if (i.activity === 'high') return { value: 2.0, label: 'Active / working adult dog (2.0 x RER)' };
    return i.neutered
      ? { value: 1.6, label: 'Neutered adult dog (1.6 x RER)' }
      : { value: 1.8, label: 'Intact adult dog (1.8 x RER)' };
  }
  if (i.lifeStage === 'young' || i.lifeStage === 'growing') return { value: 2.5, label: 'Kitten (2.5 x RER)' };
  if (i.goal === 'lose') return { value: 0.8, label: 'Weight loss (0.8 x RER at target weight)' };
  if (i.lifeStage === 'senior') return { value: 1.1, label: 'Senior cat (1.1 x RER)' };
  if (i.activity === 'low') return { value: 1.0, label: 'Inactive / indoor cat (1.0 x RER)' };
  if (i.activity === 'high') return { value: 1.6, label: 'Very active cat (1.6 x RER)' };
  return i.neutered
    ? { value: 1.2, label: 'Neutered adult cat (1.2 x RER)' }
    : { value: 1.4, label: 'Intact adult cat (1.4 x RER)' };
}

export const TOXIC_FOODS = {
  dog: ['Chocolate and cocoa', 'Xylitol (sugar-free gum, some peanut butters)', 'Grapes and raisins', 'Onions, garlic, leeks, chives', 'Macadamia nuts', 'Alcohol and raw yeast dough', 'Caffeine', 'Cooked bones (splinter)', 'Avocado pit/skin', 'Fatty trimmings (pancreatitis risk)'],
  cat: ['Lilies (all parts, even pollen or vase water - kidney failure)', 'Onions, garlic, leeks, chives', 'Chocolate and caffeine', 'Grapes and raisins', 'Alcohol and raw yeast dough', 'Xylitol', 'Dog food as a staple (lacks taurine)', 'Raw fish as a staple (thiamine loss)', 'Milk (most adult cats are lactose intolerant)', 'Essential oils and paracetamol (not food, but common poisonings)'],
};

export const HEALTHY_SNACKS = {
  dog: ['Plain cooked chicken or turkey (no seasoning)', 'Carrot sticks', 'Green beans', 'Apple slices (no core or seeds)', 'Plain pumpkin purée', 'Blueberries'],
  cat: ['Small pieces of plain cooked chicken or turkey', 'Freeze-dried meat treats', 'A little plain cooked fish (boneless)', 'Cat grass to nibble'],
};

export function nutritionPlan(i: NutritionInput) {
  const kg = i.goal === 'lose' && i.targetKg ? i.targetKg : i.weightKg;
  const f = factor(i);
  const restingKcal = rer(kg);
  const dailyKcal = restingKcal * f.value;
  const meals = i.lifeStage === 'young' ? 4 : i.lifeStage === 'growing' ? 3 : i.species === 'cat' ? 3 : 2;
  const foodKcal = dailyKcal * 0.9; // leave ~10% for treats
  const cups = foodKcal / i.kcalPerCup;
  return {
    rerKcal: Math.round(restingKcal),
    dailyKcal: Math.round(dailyKcal),
    factor: f,
    mealsPerDay: meals,
    cupsPerDay: Math.round(cups * 100) / 100,
    cupsPerMeal: Math.round((cups / meals) * 100) / 100,
    treatKcal: Math.round(dailyKcal * 0.1),
    waterMl: Math.round(i.weightKg * 50), // ~50 ml/kg/day is a typical maintenance estimate
    foodsToAvoid: TOXIC_FOODS[i.species],
    healthySnacks: HEALTHY_SNACKS[i.species],
  };
}

// Readable fraction of a cup, e.g. 1.3 -> "1 1/3 cups"
export function cupsText(c: number): string {
  const whole = Math.floor(c);
  const fracs: [number, string][] = [[0, ''], [0.25, '1/4'], [1 / 3, '1/3'], [0.5, '1/2'], [2 / 3, '2/3'], [0.75, '3/4'], [1, '']];
  const [v, s] = fracs.reduce((best, f) => (Math.abs(f[0] - (c - whole)) < Math.abs(best[0] - (c - whole)) ? f : best));
  const w = whole + (v === 1 ? 1 : 0);
  const text = [w ? String(w) : '', s].filter(Boolean).join(' ') || '<1/4';
  return `${text} cup${w > 1 || (w === 1 && s) ? 's' : ''}`;
}
