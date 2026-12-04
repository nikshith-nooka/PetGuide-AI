// `npm run check`: one runnable check for the non-trivial offline logic (runs under plain node, no deps).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classify, findRedFlags, tokenize, triage, type SymptomModel } from '../lib/symptomModel.ts';
import { cupsText, nutritionPlan, rer } from '../lib/nutrition.ts';
import { search } from '../lib/retrieval.ts';
import { UrgencyLevel } from '../types.ts';

// --- tokenizer matches scikit-learn: lowercase, 2+ word chars, plus bigrams
assert.deepEqual(tokenize("My dog's ear, a bit RED"), ['my', 'dog', 'ear', 'bit', 'red', 'my dog', 'dog ear', 'ear bit', 'bit red']);

// --- symptom classifier on the shipped model
const model: SymptomModel = JSON.parse(readFileSync(new URL('../public/models/symptoms.json', import.meta.url), 'utf8'));
const top = (t: string) => classify(model, t)[0].label;
assert.equal(top('He keeps shaking his head and scratching his ear, and it smells bad'), 'Ear Infections');
assert.equal(top('She has had diarrhea and vomited twice since yesterday'), 'Digestive Issues');
assert.equal(top('I found fleas and he is scratching constantly; also saw worms in the stool'), 'Parasites');
assert.equal(top('He is limping on his back leg and is stiff getting up'), 'Mobility Problems');
const probs = classify(model, 'red itchy rash on belly');
assert.ok(Math.abs(probs.reduce((s, p) => s + p.prob, 0) - 1) < 1e-9, 'probabilities sum to 1');

// --- red flags force Emergency regardless of the classifier
for (const t of [
  'my dog ate a whole bar of dark chocolate',
  'he is having trouble breathing and his gums look blue',
  'she had a seizure ten minutes ago',
  'his belly is swollen and he keeps retching but nothing comes up',
  'my cat is straining in the litter box and cannot pee',
  'the cut is bleeding heavily and won\'t stop',
  'he collapsed in the garden',
]) {
  assert.ok(findRedFlags(t).length > 0, `red flag expected: ${t}`);
  assert.equal(triage(model, t).result.urgencyLevel, UrgencyLevel.Emergency, t);
}
assert.deepEqual(findRedFlags('he has a mild itchy rash on his belly'), []);
assert.equal(triage(model, 'mild flaky skin and some itching on her back').result.urgencyLevel, UrgencyLevel.HomeCare);
assert.equal(triage(model, 'vomiting and has blood in stool, not eating').result.urgencyLevel, UrgencyLevel.VetVisitSoon);

// --- nutrition: RER = 70 * kg^0.75
assert.equal(Math.round(rer(10)), 394);
const dog = nutritionPlan({ species: 'dog', weightKg: 10, lifeStage: 'adult', neutered: true, activity: 'normal', goal: 'maintain', kcalPerCup: 350 });
assert.equal(dog.dailyKcal, Math.round(rer(10) * 1.6));
assert.equal(dog.mealsPerDay, 2);
assert.ok(Math.abs(dog.cupsPerDay - (rer(10) * 1.6 * 0.9) / 350) < 0.01);
const cat = nutritionPlan({ species: 'cat', weightKg: 6, targetKg: 5, lifeStage: 'adult', neutered: true, activity: 'normal', goal: 'lose', kcalPerCup: 450 });
assert.equal(cat.dailyKcal, Math.round(rer(5) * 0.8), 'cat weight loss uses target weight and 0.8');
assert.ok(cat.foodsToAvoid.some(f => f.startsWith('Lilies')));
assert.equal(cupsText(1.5), '1 1/2 cups');
assert.equal(cupsText(0.34), '1/3 cup');
assert.equal(cupsText(2), '2 cups');

// --- retrieval assistant finds the obvious passage
assert.match(search('how often should I trim my dog\'s nails')[0].doc.topic, /nail/i);
assert.match(search('is chocolate bad for dogs')[0].doc.topic, /toxic|poison/i);

console.log('check: all assertions passed');
