// `npm run check`: one runnable check for the non-trivial offline logic (plain node; fake-indexeddb stands in for the browser DB).
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Dexie from 'dexie';
import { charWbNgrams, classify, findRedFlags, tokenize, triage, type SymptomModel } from '../lib/symptomModel.ts';
import { cupsText, nutritionPlan, rer } from '../lib/nutrition.ts';
import { search } from '../lib/retrieval.ts';
import { UrgencyLevel } from '../types.ts';
import * as store from '../lib/db.ts';
import { TABLES, ValidationError, ageOf, fmtKg, lifeStageOf, problems, type PetRec, type ReminderRec, type CarePrefRec } from '../lib/schema.ts';
import { computeAlerts, groupAlerts, lastDoseDue, nextDue, snoozeOptions, upcomingReminders, weightTrend, type Alert, type AlertInput } from '../lib/alerts.ts';
import { carePlan, describe, noteQuote, whatWeKnow, type PlanFacts } from '../lib/carePlan.ts';
import { BREEDS } from '../data/breeds.ts';
import { resolveView, viewFromPath, tabOf, urlOf, isAppPath } from '../lib/routes.ts';
import { BREED_ENTRIES, filterBreeds, similarBreeds } from '../lib/breedExplorer.ts';
import { GUIDES, askAbout, findGuides } from '../lib/guides.ts';
import { lostPetPoster } from '../lib/offline.ts';
import { birthDateFromAge, draftProblems, emptyDraft, petFromDraft, savePetFromDraft, weightKg, UNKNOWN_BREED } from '../lib/onboarding.ts';
import { careTips, nutritionDefaults, triageContext } from '../lib/personalize.ts';
import * as accounts from '../lib/accounts.ts';
import { createHash } from 'node:crypto';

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

// --- v2 model: char_wb n-grams and probabilities match ml/evaluate.py (fixtures computed with ml/.venv/bin/python)
assert.deepEqual(charWbNgrams('a  bc\td'), [' a', 'a ', ' a ', ' b', 'bc', 'c ', ' bc', 'bc ', ' bc ', ' d', 'd ', ' d ']);
assert.deepEqual(charWbNgrams('Ear!'), [' e', 'ea', 'ar', 'r!', '! ', ' ea', 'ear', 'ar!', 'r! ', ' ear', 'ear!', 'ar! ', ' ear!', 'ear! ']);
assert.deepEqual(charWbNgrams('café 🐶'), [' c', 'ca', 'af', 'fé', 'é ', ' ca', 'caf', 'afé', 'fé ', ' caf', 'café', 'afé ', ' café', 'café ', ' 🐶', '🐶 ', ' 🐶 ']);
const V2 = new URL('../public/models/symptoms_v2.json', import.meta.url);
if (existsSync(V2)) {
  const v2: SymptomModel = JSON.parse(readFileSync(V2, 'utf8'));
  // ponytail: fixtures belong to the v2 file they were computed from (cv_acc 0.7982); recompute them when it's retrained.
  const expected: [string, Record<string, number>][] = [
    ['He keeps shaking his head and scratching his ear, and it smells bad', { 'Digestive Issues': 0.022971, 'Ear Infections': 0.749726, 'Mobility Problems': 0.004706, Parasites: 0.139365, 'Skin Irritations': 0.083232 }],
    ['She has had diarrhea and vomited twice since yesterday', { 'Digestive Issues': 0.999044, 'Ear Infections': 0.000114, 'Mobility Problems': 0.000131, Parasites: 0.000425, 'Skin Irritations': 0.000285 }],
    ['limping   on his back leg\tafter the walk', { 'Digestive Issues': 0.000079, 'Ear Infections': 0.000378, 'Mobility Problems': 0.998859, Parasites: 0.000243, 'Skin Irritations': 0.00044 }],
    ['red itchy rash on belly, licking a lot', { 'Digestive Issues': 0.005825, 'Ear Infections': 0.00014, 'Mobility Problems': 0.000302, Parasites: 0.021226, 'Skin Irritations': 0.972507 }],
    ['café crème? 🐶 a', { 'Digestive Issues': 0.092651, 'Ear Infections': 0.207341, 'Mobility Problems': 0.204749, Parasites: 0.226475, 'Skin Irritations': 0.268783 }],
  ];
  if ((v2 as { cv_acc?: number }).cv_acc === 0.7982) {
    for (const [text, want] of expected) {
      for (const p of classify(v2, text)) assert.ok(Math.abs(p.prob - want[p.label]) < 1e-4, `${text}: ${p.label} ${p.prob} vs ${want[p.label]}`);
    }
  } else console.log('check: symptoms_v2.json changed since the parity fixtures were computed; parity skipped');
  assert.equal(classify(v2, 'He keeps shaking his head and scratching his ear').at(0)?.label, 'Ear Infections');
} else console.log('check: no symptoms_v2.json, v2 parity skipped');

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
// wordings the first word list missed or never saw (README, "Known weaknesses"); each one must keep escalating
for (const t of [
  "my dog got hit by a scooter",
  "a cobra bit my dog",
  "she is limp and cold",
  "she is breathing really fast and her tongue looks blue",
  "my cat has not peed in two days",
  "my dog stopped breathing",
  "there is a lot of blood coming from his leg",
  "he won't wake up",
  "stung by a bee and his face is swelling up",
  "my dog isn't moving",
  "he is bleeding and it won't stop",
  "temperature of 106",
  "he keeps shaking uncontrollably",
  "my dog drowned",
  "electrocuted by chewing a cable",
  "ate a slug pellet",
  "he is hardly breathing",
  "she took no breaths for a minute",
  "my cat fell into a washing machine",
  "kitten is ice cold and barely moves",
  "he swallowed a fish hook",
  "dog got into the bin and ate mouldy bread and is now trembling",
  "a truck clipped her",
  "she's been having contractions for 5 hours and no pups",
  "his belly blew up like a balloon",
  "there's blood pouring out of his nose",
  "my cat keeps going to the tray but no pee comes out",
  "she keeps falling over and her eyes are flicking side to side",
  "he ate a whole packet of raisins",
  "my dog licked up coolant from the garage",
  "her back end just stopped working",
  "he is having trouble getting air",
  "my rabbit has not eaten or pooped for a day",
  "he was bitten by a viper",
  "my cat drank from a bottle of floor cleaner",
  "he's turning blue",
  "he's fighting for every breath",
  "my dog fainted on our walk",
  "she got into my purse and ate gum with xylitol",
  "her stomach is huge and she keeps drooling and trying to be sick",
  "blood is dripping fast from his ear and i can't stop it",
  "my cat screams in the litter box and nothing comes out",
  "he got kicked by a horse",
  "my puppy is floppy and cold",
  "he chewed through a lamp cord and got a shock",
  "she ate part of a lily plant",
  "my dog has been fitting for five minutes",
  "a dog attacked her and there's a big hole in her neck",
  "he keeps gagging like something is stuck in his throat",
  "she swallowed some super glue",
  "his eye is hanging out",
  "was locked in the car and is drooling and wobbly",
  "she gave birth to two and has been pushing for 3 hours",
  "he got stung and his whole head swelled up",
  "his gums look white as paper",
  "my cat suddenly can't use her back legs and is crying",
]) assert.equal(triage(model, t).result.urgencyLevel, UrgencyLevel.Emergency, t);
for (const t of [
  "she is not moving as fast as she used to on walks",
  "he hasn't peed in the house for weeks",
  "he isn't waking me up at night anymore",
  "his floppy ears smell",
  "her tongue is pink and she is panting after a run",
  "temperature is 101.5 and he is itchy",
  "she won't stop licking her paw",
]) assert.deepEqual(findRedFlags(t), [], t);
// every result that isn't an emergency still says when not to wait
assert.match(triage(model, 'mild flaky skin and some itching on her back').result.recommendations, /go to a vet now if your pet struggles to breathe/);
// negation: a sign the owner rules out in so many words doesn't escalate; anything less certain still does
assert.deepEqual(findRedFlags("small cut on his paw, it's not bleeding heavily"), []);
assert.deepEqual(findRedFlags('he has not had a seizure, he twitches when he dreams'), []);
assert.deepEqual(findRedFlags('no signs of bloat, his belly is soft'), []);
assert.match(triage(model, "small cut on his paw, it's not bleeding heavily").result.recommendations, /no sign of: heavy bleeding/);
for (const t of ['he is not breathing properly', "my dog isn't breathing", 'she doesn\u2019t respond when I touch her', "I'm not sure if he ate chocolate",
  "I don't think she ate the grapes", "he didn't eat the chocolate, he ate the raisins", "he's no longer bleeding heavily but very weak",
  "she isn't eating and can't stand up", 'no, he is having a seizure', 'he has never had a seizure before but tonight he was paddling']) {
  assert.equal(triage(model, t).result.urgencyLevel, UrgencyLevel.Emergency, `negation must not hide: ${t}`);
}
// customer-facing copy: no machine-learning words
assert.ok(!/classifier|text model|retrain/i.test(JSON.stringify(triage(model, 'red itchy rash on his belly').result)));
assert.equal(triage(model, 'mild flaky skin and some itching on her back').result.urgencyLevel, UrgencyLevel.HomeCare);
assert.equal(triage(model, 'vomiting and has blood in stool, not eating').result.urgencyLevel, UrgencyLevel.VetVisitSoon);
// an emergency never carries the reassuring "most mild cases settle" background text
const choc = triage(model, 'my dog ate a whole bar of dark chocolate and vomited').result;
assert.equal(choc.urgencyLevel, UrgencyLevel.Emergency);
assert.ok(!/settle|mild/i.test(choc.detailedExplanation), choc.detailedExplanation);
// the profile's life stage counts as a warning sign: a puppy with mild flaky skin goes to "see a vet soon"
assert.equal(triage(model, 'mild flaky skin and some itching on her back', { lifeStage: 'young' }).result.urgencyLevel, UrgencyLevel.VetVisitSoon);
assert.equal(triage(model, 'mild flaky skin and some itching on her back', { lifeStage: 'adult' }).result.urgencyLevel, UrgencyLevel.HomeCare);
// A senior pet with vomiting is escalated, so the "most mild cases settle" reassurance must not appear.
const oldVomit = triage(model, 'she has been vomiting since this morning', { lifeStage: 'senior' }).result;
assert.equal(oldVomit.urgencyLevel, UrgencyLevel.VetVisitSoon);
assert.ok(!/settle/i.test(oldVomit.detailedExplanation), 'escalated result must not reassure');
assert.ok(/settle/i.test(triage(model, 'she has been vomiting since this morning', { lifeStage: 'adult' }).result.detailedExplanation));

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
// owner words and the pet's species: "threw up" finds the vomiting note, a cat's question isn't answered with dog notes
assert.equal(search('my cat threw up, what should I do', 3, { species: 'cat' })[0].doc.topic, 'Vomiting and diarrhoea at home');
assert.equal(search('my dog is chubby what should I do', 3, { species: 'dog' })[0].doc.topic, 'Overweight pets and weight loss');
assert.equal(search('what foods are poisonous', 3, { species: 'cat' })[0].doc.topic, 'Toxic foods and plants for cats');
assert.equal(search('what foods are poisonous', 3, { species: 'dog' })[0].doc.topic, 'Toxic foods for dogs');

// --- triage eval set: every emergency description must be escalated (ml/eval/triage_cases.json, scripts/eval_triage.ts)
{
  const v2Path = new URL('../public/models/symptoms_v2.json', import.meta.url);
  const shipped: SymptomModel = existsSync(v2Path) ? JSON.parse(readFileSync(v2Path, 'utf8')) : model;
  const { cases } = JSON.parse(readFileSync(new URL('../ml/eval/triage_cases.json', import.meta.url), 'utf8')) as { cases: [string, string, 'young' | 'adult' | 'senior', string, string][] };
  const negation = JSON.parse(readFileSync(new URL('../ml/eval/triage_negation.json', import.meta.url), 'utf8')).cases as typeof cases;
  for (const [, , stage, want, text] of [...cases, ...negation]) {
    if (want === 'E') assert.equal(triage(shipped, text, { lifeStage: stage }).result.urgencyLevel, UrgencyLevel.Emergency, `red flag missed: ${text}`);
  }
}

// --- age and life stage (fixed clock)
const NOW = new Date(2026, 5, 15, 9, 0); // 15 Jun 2026 09:00 local
const INTRO_CSS_SHA = '61504c879491c8ae3fb9a372fbf29b734e282c5a7289c8c3c3fc7fec63d8d265';
assert.equal(ageOf('2024-06-15', NOW)?.text, '2 years');
assert.equal(ageOf('2024-06-16', NOW)?.text, '1 yr 11 mo');
assert.equal(ageOf('2026-03-01', NOW)?.text, '3 months');
assert.equal(ageOf('2027-01-01', NOW), undefined);
assert.equal(lifeStageOf('dog', '2026-04-01', NOW), 'young');
assert.equal(lifeStageOf('dog', '2025-10-01', NOW), 'growing');
assert.equal(lifeStageOf('dog', '2018-01-01', NOW), 'senior');
assert.equal(lifeStageOf('cat', '2018-01-01', NOW), 'adult');

// --- validation
const base = { id: 'x', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() };
assert.deepEqual(problems('pets', { ...base, name: 'Rex', species: 'dog', breed: 'Pug', allergies: [], conditions: [] }, NOW), []);
assert.ok(problems('pets', { ...base, name: '', species: 'dog', breed: 'Pug', allergies: [], conditions: [] }, NOW).some(p => p.startsWith('Name')));
assert.ok(problems('pets', { ...base, name: 'Rex', species: 'dog', breed: 'Pug', birthDate: '2030-01-01', allergies: [], conditions: [] }, NOW).some(p => p.includes('future')));
assert.ok(problems('weights', { ...base, petId: 'p', date: '2026-06-01', kg: -1 }, NOW).some(p => p.startsWith('Weight')));
assert.ok(problems('weights', { ...base, date: '2026-06-01', kg: 5 }, NOW).includes('petId is required'));
assert.ok(problems('medications', { ...base, petId: 'p', name: 'A', dose: '1', times: ['25:00'], everyNDays: 1, start: '2026-06-01' }, NOW).length === 1);
assert.ok(problems('medications', { ...base, petId: 'p', name: 'A', dose: '1', times: ['08:00'], everyNDays: 1, start: '2026-06-02', end: '2026-06-01' }, NOW).length === 1);
assert.ok(problems('vaccinations', { ...base, petId: 'p', name: 'Rabies', date: '2026-06-01', nextDue: '2026-05-01' }, NOW).length === 1);
assert.ok(problems('vets', { ...base, name: 'Clinic', phone: 'call me' }, NOW).length === 1);

// --- alert rules (fixed clock, no database)
const pet = { ...base, id: 'p1', name: 'Rex', species: 'dog', breed: 'Pug', allergies: [], conditions: [] } as PetRec;
const empty: AlertInput = { pets: [pet], weights: [], medications: [], vaccinations: [], reminders: [], symptomChecks: [], skinScans: [], vets: [] };
const ids = (x: Partial<AlertInput>) => computeAlerts({ ...empty, ...x }, NOW).map(a => a.id.split(':')[0]);
assert.deepEqual(ids({}), ['wnone'], 'a pet with no weights gets a weigh-in nudge');
const w = (id: string, date: string, kg: number) => ({ ...base, id, petId: 'p1', date, kg });
assert.deepEqual(ids({ weights: [w('a', '2026-05-20', 10), w('b', '2026-06-10', 11.5)] }), ['wchg'], '15% gain in 3 weeks');
assert.deepEqual(ids({ weights: [w('a', '2026-05-20', 10), w('b', '2026-06-10', 10.5)] }), [], '5% is fine');
assert.deepEqual(ids({ weights: [w('a', '2026-04-01', 10), w('b', '2026-06-10', 12)] }), [], 'change spread over more than 30 days');
assert.deepEqual(ids({ weights: [w('a', '2026-05-01', 10)] }), ['wnone'], 'last weight 45 days ago');
const ok = { weights: [w('a', '2026-06-10', 10)] };
const med = { ...base, id: 'm1', petId: 'p1', name: 'Apoquel', dose: '1 tablet', times: ['08:00', '20:00'], everyNDays: 1, start: '2026-06-01' };
assert.equal(lastDoseDue(med, NOW)?.getHours(), 8);
assert.equal(lastDoseDue({ ...med, everyNDays: 2, start: '2026-06-14' }, NOW)?.getDate(), 14, 'every other day: yesterday 20:00');
assert.equal(lastDoseDue({ ...med, start: '2026-06-16' }, NOW), undefined, 'not started');
assert.deepEqual(computeAlerts({ ...empty, ...ok, medications: [{ ...med, times: ['07:30'] }] }, NOW).map(a => a.level), ['warning'], 'a dose 90 minutes late is overdue');
assert.deepEqual(ids({ ...ok, medications: [{ ...med, lastGivenAt: new Date(2026, 5, 15, 8, 5).toISOString() }] }), [], 'given');
assert.deepEqual(computeAlerts({ ...empty, ...ok, medications: [{ ...med, times: ['08:59'] }] }, NOW).map(a => a.level), ['info'], 'just due');
const rem = { ...base, id: 'r1', petId: 'p1', title: 'Flea drops', type: 'medication' as const, repeat: 'monthly' as const, done: false };
assert.deepEqual(ids({ ...ok, reminders: [{ ...rem, dueAt: new Date(2026, 5, 15, 8, 30).toISOString() }] }), ['rem']);
assert.deepEqual(ids({ ...ok, reminders: [{ ...rem, dueAt: new Date(2026, 5, 15, 9, 1).toISOString() }] }), [], 'not due yet');
assert.deepEqual(ids({ ...ok, reminders: [{ ...rem, dueAt: new Date(2026, 5, 1).toISOString(), done: true }] }), [], 'done');
assert.equal(new Date(nextDue(new Date(2026, 0, 31, 9).toISOString(), 'weekly', new Date(2026, 0, 31, 10))!).getDate(), 7);
// a daily reminder missed for a week comes back tomorrow morning, not as seven overdue copies
assert.equal(nextDue(new Date(2026, 5, 8, 8).toISOString(), 'daily', NOW), new Date(2026, 5, 16, 8).toISOString());
assert.equal(nextDue(new Date(2026, 5, 15, 8).toISOString(), 'weekly', NOW), new Date(2026, 5, 22, 8).toISOString());
assert.equal(nextDue(NOW.toISOString(), 'none'), undefined);
// quarterly repeats every 3 months (adult deworming), skipping missed quarters
assert.equal(nextDue(new Date(2026, 2, 10, 9).toISOString(), 'quarterly', NOW), new Date(2026, 8, 10, 9).toISOString());
assert.deepEqual(problems('reminders', { ...base, ...rem, repeat: 'quarterly', dueAt: NOW.toISOString() }, NOW), []);
// snooze "until morning": after midnight it is 9:00 today, after 9:00 it is 9:00 tomorrow, and the label says which
{
  const early = snoozeOptions(new Date(2026, 5, 15, 0, 30))[1], late = snoozeOptions(new Date(2026, 5, 15, 10))[1];
  assert.equal(early.until.getTime(), new Date(2026, 5, 15, 9).getTime());
  assert.match(early.label, /^Today /); assert.match(early.spoken, /this morning/);
  assert.equal(late.until.getTime(), new Date(2026, 5, 16, 9).getTime());
  assert.match(late.label, /^Tomorrow /);
}
// the phone tab bar: the pet profile lights up Records, not More; every screen lights up at most one tab
assert.equal(tabOf('pet_profile'), 'Records');
assert.equal(tabOf('breeds'), 'Care');
assert.equal(tabOf('settings'), 'More');
const vax = (id: string, date: string, nextDue: string) => ({ ...base, id, petId: 'p1', name: 'Rabies', date, nextDue });
assert.deepEqual(ids({ ...ok, vaccinations: [vax('v1', '2025-06-25', '2026-06-25')] }), ['vax'], 'due in 10 days');
assert.deepEqual(ids({ ...ok, vaccinations: [vax('v1', '2025-07-15', '2026-07-15')] }), [], 'due in 30 days');
assert.deepEqual(ids({ ...ok, vaccinations: [vax('v1', '2025-06-01', '2026-06-01'), vax('v2', '2026-06-02', '2027-06-02')] }), [], 'superseded by a newer shot');
const sc = (id: string, daysAgo: number, category: string, urgency: 'Home Care' | 'Emergency' = 'Home Care') =>
  ({ ...base, id, petId: 'p1', input: 'x', category, confidence: 0.6, urgency, issues: [], createdAt: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString() });
assert.deepEqual(ids({ ...ok, symptomChecks: [sc('s1', 1, 'Digestive Issues'), sc('s2', 3, 'Digestive Issues'), sc('s3', 6, 'Digestive Issues')] }), ['rep']);
assert.deepEqual(ids({ ...ok, symptomChecks: [sc('s1', 1, 'Digestive Issues'), sc('s2', 3, 'Digestive Issues'), sc('s3', 8, 'Digestive Issues')] }), [], 'third one is outside 7 days');
const emg = computeAlerts({ ...empty, ...ok, symptomChecks: [sc('s1', 0.1, 'Toxins', 'Emergency')], vets: [{ ...base, id: 'vt', name: 'Paws Clinic', phone: '555 0100' }] }, NOW);
assert.equal(emg[0].level, 'urgent');
assert.equal(emg[0].phone, '555 0100');
assert.deepEqual(ids({ ...ok, symptomChecks: [sc('s1', 2, 'Toxins', 'Emergency')] }), [], 'emergency banner lasts 24 hours');

// --- database: CRUD, validation, cascade + undo, audit, migration, backup
async function dbChecks() {
  store.useDatabase(`check-${Date.now()}`);
  const rex = await store.create('pets', { name: 'Rex', species: 'dog', breed: 'Pug', allergies: [], conditions: [] });
  assert.ok(rex.id && rex.createdAt === rex.updatedAt);
  await assert.rejects(store.create('pets', { name: '', species: 'dog', breed: 'Pug', allergies: [], conditions: [] }), ValidationError);
  await assert.rejects(store.create('weights', { petId: 'nope', date: '2026-01-01', kg: 5 }), /no longer exists/);
  const wt = await store.create('weights', { petId: rex.id, date: '2026-01-01', kg: 8 });
  await new Promise(r => setTimeout(r, 5));
  const wt2 = await store.update('weights', wt.id, { kg: 8.4 });
  assert.equal(wt2.kg, 8.4);
  assert.equal(wt2.createdAt, wt.createdAt);
  assert.ok(wt2.updatedAt > wt.updatedAt);
  await assert.rejects(store.update('weights', wt.id, { kg: 0 }), ValidationError);
  assert.equal((await store.db.t('weights').get(wt.id))?.kg, 8.4, 'failed update leaves the row alone');
  await store.create('medications', { petId: rex.id, name: 'Apoquel', dose: '1', times: ['08:00'], everyNDays: 1, start: '2026-01-01' });
  await store.create('vets', { name: 'Paws', phone: '555', petId: rex.id });
  await store.setSetting('currentPetId', rex.id);
  await store.create('carePrefs', { petId: rex.id, itemId: 'fleas', decision: 'dismissed' });
  await assert.rejects(store.create('carePrefs', { petId: rex.id, itemId: 'fleas', decision: 'maybe' as 'dismissed' }), ValidationError);

  // single delete + undo
  const snap1 = await store.remove('weights', wt.id);
  assert.equal(await store.db.t('weights').count(), 0);
  await store.restore(snap1);
  assert.equal(await store.db.t('weights').count(), 1);

  // backup round trip, taken before the cascade
  const backup = await store.exportBackup();
  assert.equal(backup.schemaVersion, store.SCHEMA_VERSION);
  assert.equal(backup.data.carePrefs?.length, 1, 'care-plan answers are in the backup');
  // a version-1 backup (before care plans) still restores
  const v1 = JSON.parse(JSON.stringify(backup));
  delete v1.data.carePrefs; v1.schemaVersion = 1; v1.checksum = await store.sha256(store.canonical(v1.data));
  assert.ok((await store.importBackup(v1)).ok, 'version 1 backups are readable');
  const tampered = JSON.parse(JSON.stringify(backup));
  tampered.data.weights[0].kg = 99;
  assert.match((await store.importBackup(tampered)).errors[0], /Checksum/);
  assert.match((await store.importBackup({ ...backup, schemaVersion: 99 })).errors[0], /schema version 99/);
  assert.match((await store.importBackup({ foo: 1 })).errors[0], /not a PetGuide backup/);

  // cascade delete removes every child, clears the current pet; undo restores all of it
  const snap = await store.deletePet(rex.id);
  for (const t of ['pets', 'weights', 'medications', 'vets', 'carePrefs'] as const) assert.equal(await store.db.t(t).count(), 0, t);
  assert.equal(await store.getSetting('currentPetId'), undefined);
  await store.restore(snap);
  assert.equal(await store.db.t('medications').count(), 1);
  await store.deletePet(rex.id);

  // dry run writes nothing, real import restores everything
  const preview = await store.importBackup(backup);
  assert.ok(preview.ok, preview.errors.join());
  assert.deepEqual(preview.counts.weights, { add: 1, replace: 0 });
  assert.equal(await store.db.pets.count(), 0, 'dry run is read-only');
  assert.ok((await store.importBackup(backup, { dryRun: false })).ok);
  assert.equal(await store.db.t('weights').count(), 1);
  assert.equal((await store.importBackup(backup)).counts.pets?.replace, 1, 'second import replaces, not duplicates');
  const orphan = JSON.parse(JSON.stringify(backup));
  orphan.data.pets = [];
  orphan.checksum = await store.sha256(store.canonical(orphan.data));
  await store.deleteAllData();
  assert.ok((await store.importBackup(orphan)).errors.some(e => e.includes("isn't in the backup")), 'referential check');

  // audit log is append-only and records every write
  await store.importBackup(backup, { dryRun: false });
  const ops = (await store.db.audit.toArray()).map(a => a.op);
  assert.ok(ops.includes('import'));
  await store.deleteAllData();

  // migration from the old localStorage keys runs once, then removes them
  const ls = new Map<string, string>([
    ['petguide.pet', JSON.stringify({ name: 'Mia', breed: 'Siamese', age: '15-20 years', species: 'cat' })],
    ['petguide.history', JSON.stringify([{ ts: '2026-01-02T10:00:00.000Z', kind: 'symptom', summary: 'Vomiting' }, { ts: 'bad', kind: '', summary: '' }])],
    ['petguide.feedback', JSON.stringify([{ id: 'f1', ts: '2026-01-02T10:00:00.000Z', task: 'skin', label: 'Hot spot', predicted: 'Ringworm', confidence: 0.4, correct: false }])],
    ['petguide.vets', JSON.stringify([{ name: 'Cat Clinic', phone: '555 0101' }])],
  ]);
  const storage = { getItem: (k: string) => ls.get(k) ?? null, removeItem: (k: string) => void ls.delete(k) };
  assert.equal((await store.migrateFromLocalStorage(storage)).migrated, 4, 'pet + 1 good history row + feedback + vet');
  assert.equal(ls.size, 0, 'old keys removed');
  const mia = (await store.db.pets.toArray())[0];
  assert.equal(mia.species, 'cat');
  assert.equal(await store.getSetting('currentPetId'), mia.id);
  assert.equal((await store.migrateFromLocalStorage(storage)).migrated, 0, 'idempotent');
}
await dbChecks();

// --- routes: the guard sends a pet-less account to onboarding, never to a pet screen
assert.equal(resolveView(null, false), 'onboarding');
assert.equal(resolveView(null, true), 'dashboard');
assert.equal(resolveView(viewFromPath('/health-log'), false), 'onboarding');
assert.equal(resolveView(viewFromPath('/settings'), false), 'settings');
assert.equal(viewFromPath('/create-profile'), 'onboarding', 'old address still works');
assert.equal(viewFromPath('/reminders/'), 'reminders');
assert.equal(viewFromPath('/nope'), null);
// ...and the same under a sub-path (GitHub Pages: BASE_PATH=/PetGuide-AI/)
assert.equal(urlOf('health_log'), '/health-log');
assert.equal(urlOf('health_log', '/PetGuide-AI'), '/PetGuide-AI/health-log');
assert.equal(viewFromPath('/PetGuide-AI/health-log', '/PetGuide-AI'), 'health_log');
assert.equal(viewFromPath('/PetGuide-AI/', '/PetGuide-AI'), null, 'the base itself is the start page');
assert.equal(viewFromPath('/PetGuide-AI', '/PetGuide-AI'), null);
assert.equal(viewFromPath('/PetGuide-AIx/health-log', '/PetGuide-AI'), null, 'only a whole path segment is the base');
// --- 404s: only the app's own addresses are pages; the worker answers the rest with a 404
for (const p of ['/', '/dashboard', '/reminders/', '/create-profile']) assert.ok(isAppPath(p), p);
for (const p of ['/admin', '/login', '/no-such-page', '/dashboard/x']) assert.ok(!isAppPath(p), p);
assert.ok(isAppPath('/PetGuide-AI/', '/PetGuide-AI') && !isAppPath('/PetGuide-AI/admin', '/PetGuide-AI'));
for (const [, p] of readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8').matchAll(/<loc>https:\/\/petguide\.nikshith\.cv(\/[^<]*)<\/loc>/g))
  assert.ok(isAppPath(p), `sitemap lists ${p}, which is not a page`);

// --- onboarding: answers become a pet record
assert.equal(birthDateFromAge(2, 3, NOW), '2024-03-15');
assert.equal(birthDateFromAge(0, 0, NOW), '2026-06-15');
assert.equal(birthDateFromAge(1, 4, new Date(2026, 6, 31)), '2025-03-31');
assert.equal(birthDateFromAge(0, 5, new Date(2026, 6, 31)), '2026-02-28', 'day clamped to the end of a short month');
assert.equal(birthDateFromAge(50, 0, NOW), undefined);
assert.equal(weightKg({ weight: '22', unit: 'lb' }), 9.98);
assert.equal(weightKg({ weight: '4,5', unit: 'kg' }), 4.5);
assert.equal(weightKg({ weight: '', unit: 'kg' }), undefined);
assert.deepEqual(Object.keys(draftProblems(emptyDraft(), NOW)), ['name']);
assert.deepEqual(Object.keys(draftProblems({ ...emptyDraft(), name: 'Rex', weight: '-3' }, NOW)), ['weight']);
assert.deepEqual(Object.keys(draftProblems({ ...emptyDraft(), name: 'Rex', age: { mode: 'birthday', birthDate: '2027-01-01' } }, NOW)), ['age']);
const fromDraft = petFromDraft({ ...emptyDraft(), name: ' Nala ', species: 'cat', breed: 'bengal', age: { mode: 'approx', years: 11, months: 0 }, neutered: 'yes', activity: 'low', needs: ['joints', 'joints'] }, NOW);
assert.deepEqual(fromDraft, { name: 'Nala', species: 'cat', breed: 'Bengal', allergies: [], conditions: [], needs: ['joints'], lifespan: '12-16 years', birthDate: '2015-06-15', neutered: true, activity: 'low' });
assert.equal(petFromDraft({ ...emptyDraft(), name: 'Pip' }, NOW).breed, UNKNOWN_BREED, 'breed is optional');

// --- personalisation: the onboarding answers change what the app suggests
const nala = { ...base, ...fromDraft } as PetRec;
const facts = { hasWeight: true, daysSinceWeight: 3, hasVet: true, vaccinations: 2, medications: 0 };
const tipIds = (p: PetRec, f = facts) => careTips(p, f, NOW, 20).map(t => t.id);
assert.ok(tipIds(nala).includes('senior'), 'an 11-year-old cat gets the senior check-up tip');
assert.ok(tipIds(nala).includes('joints'), 'the joints need is answered');
assert.ok(!tipIds({ ...nala, needs: [] }).includes('joints'));
assert.ok(tipIds({ ...nala, birthDate: '2026-04-01' }, { ...facts, vaccinations: 0 }).includes('young-vax'), 'a kitten without vaccinations');
assert.deepEqual(careTips({ ...nala, needs: [] }, { hasWeight: false, hasVet: false, vaccinations: 0, medications: 0 }, NOW).map(t => t.id), ['weigh', 'senior', 'vet', 'breed'], 'most useful first, at most 4');
assert.ok(tipIds({ ...nala, needs: ['meds'] }).includes('meds'));
assert.ok(!tipIds({ ...nala, needs: ['meds'] }, { ...facts, medications: 1 }).includes('meds'), 'medicine already added');
assert.ok(careTips(nala, facts, NOW, 20).every(t => !/diagnos(e|is) (of|that) your/i.test(t.body)));
assert.deepEqual(nutritionDefaults(nala, 4.2, NOW), { species: 'cat', weightKg: 4.2, lifeStage: 'senior', neutered: true, activity: 'low', goal: 'maintain' });
assert.equal(nutritionDefaults({ ...nala, needs: ['weight'] }, 6, NOW).goal, 'lose');
assert.deepEqual(triageContext(nala, NOW), { lifeStage: 'senior' });

// --- weight: one formatting rule, and a gentle flag on fast change
assert.equal(fmtKg(4.08), '4.1 kg');
assert.equal(fmtKg(4.1), '4.1 kg');
assert.equal(fmtKg(12), '12.0 kg');
assert.equal(fmtKg(0.354), '0.35 kg');
assert.equal(fmtKg(4.08 - 3.6, 4.08), '0.5 kg', 'a difference uses the precision of its weight');
const wi = (date: string, kg: number) => ({ ...base, id: date, petId: 'p', date, kg });
assert.equal(weightTrend([wi('2026-06-01', 4.0), wi('2026-06-14', 4.5)])?.fast, true, '12.5% in two weeks');
assert.equal(weightTrend([wi('2026-05-20', 10), wi('2026-06-14', 9.2)])?.fast, true, '8% loss in 25 days is over 2% a week');
assert.equal(weightTrend([wi('2026-05-20', 10), wi('2026-06-14', 9.8)])?.fast, false, '2% in 25 days is steady');
assert.equal(weightTrend([wi('2026-06-14', 10)]), undefined);

// --- notifications centre groups
{
  const mk = (id: string, dueAt?: string, level: Alert['level'] = 'info'): Alert => ({ id, level, petId: 'p', title: id, detail: '', dueAt });
  const at = (h: number, d = 0) => new Date(2026, 5, 15 + d, h, 0).toISOString();
  const g = groupAlerts([mk('rem:a', at(6)), mk('rem:b', at(8, 0)), mk('vax:c', at(0, 3)), mk('wchg:d'), mk('emg:e', undefined, 'urgent'), mk('rem:f', at(20))], NOW);
  assert.deepEqual(g.overdue.map(a => a.id), ['rem:a']);
  assert.deepEqual(g.today.map(a => a.id), ['emg:e', 'wchg:d', 'rem:b', 'rem:f']);
  assert.deepEqual(g.upcoming.map(a => a.id), ['vax:c']);
  const rem = (id: string, dueAt: string, done = false) => ({ ...base, id, petId: 'p', title: id, type: 'other', dueAt, repeat: 'none', done }) as ReminderRec;
  assert.deepEqual(upcomingReminders([rem('soon', at(12, 2)), rem('far', at(12, 9)), rem('past', at(6)), rem('done', at(12, 1), true)], [], NOW).map(a => a.id.split(':')[1]), ['soon']);
}

// --- care plan: reasons, sources, and the owner's answers change what is shown
{
  const luna = { ...base, id: 'luna', name: 'Luna', species: 'cat', breed: 'Persian', birthDate: '2012-03-01', allergies: [], conditions: [], needs: [] } as PetRec;
  const none: PlanFacts = { weights: [], vaccinations: [], reminders: [], vetVisits: [], medications: 0, hasVet: true };
  assert.equal(describe(luna, NOW), 'Luna is a 14-year-old Persian cat');
  const plan = carePlan(luna, none, [], NOW);
  assert.equal(plan.find(i => i.id === 'worms')?.reminder?.repeat, 'quarterly', 'adult deworming repeats every 3 months, not once');
  const senior = plan.find(i => i.id === 'senior-checkup')!;
  assert.ok(senior && /14-year-old Persian cat/.test(senior.why) && senior.source.label === 'Care note: Senior pet care' && /Twice-yearly/.test(senior.source.quote!), 'a senior cat gets a sourced six-monthly check-up');
  assert.equal(plan.find(i => i.id === 'coat')?.reminder?.repeat, 'daily', 'a long coat gets daily combing');
  assert.ok(plan.every(i => i.why && i.source.label), 'every item says why and where from');
  assert.ok(plan.every(i => !/diagnos(e|is) (of|that) your/i.test(i.why)));
  // accepted / dismissed answers, and an open matching reminder covers the area
  const pref = (itemId: string, decision: CarePrefRec['decision'], reminderId?: string) => ({ ...base, id: itemId, petId: 'luna', itemId, decision, reminderId }) as CarePrefRec;
  const r = (id: string, title: string, dueAt: string, done = false) => ({ ...base, id, petId: 'luna', title, type: 'other', dueAt, repeat: 'none', done }) as ReminderRec;
  const facts2 = { ...none, reminders: [r('r1', 'Flea and tick treatment for Luna', new Date(2026, 5, 20).toISOString())] };
  const p2 = carePlan(luna, facts2, [pref('fleas', 'accepted', 'r1'), pref('nails', 'dismissed')], NOW);
  assert.equal(p2.find(i => i.id === 'fleas')?.status, 'accepted');
  assert.equal(p2.find(i => i.id === 'nails')?.status, 'dismissed');
  assert.equal(carePlan(luna, facts2, [], NOW).find(i => i.id === 'worms')?.status, 'covered', 'a flea reminder covers parasite prevention');
  const dentalVisit = { ...r('dv', 'Vet appointment: dental check', new Date(2026, 5, 20).toISOString()), type: 'vet' as const };
  assert.equal(carePlan(luna, { ...none, reminders: [dentalVisit] }, [], NOW).find(i => i.id === 'teeth')?.status, 'suggested', 'a dental vet visit is not daily brushing');
  // completed grooming reminders move grooming down; an overdue one moves it up
  const doneGroom = [1, 2, 3].map(k => r(`g${k}`, 'Brush Luna', new Date(2026, 5, k).toISOString(), true));
  assert.match(carePlan(luna, { ...none, reminders: doneGroom }, [], NOW).find(i => i.id === 'coat')!.learned!, /ticked off 3/);
  const late = carePlan(luna, { ...none, reminders: [r('l', 'Brush Luna', new Date(2026, 5, 1).toISOString())] }, [], NOW).find(i => i.id === 'coat')!;
  assert.ok(late.learned?.startsWith('Moved up') && late.priority < plan.find(i => i.id === 'coat')!.priority);
  // an overdue vaccination comes first
  const vax = { ...base, id: 'v', petId: 'luna', name: 'Cat flu', date: '2025-01-01', nextDue: '2026-01-01' };
  assert.equal(carePlan(luna, { ...none, vaccinations: [vax] }, [], NOW)[0].id, 'vax-overdue:cat flu');
  assert.ok(whatWeKnow(luna, facts2, p2, NOW).some(k => k.value.includes('Nail trim')), 'dismissed items are listed');
  // every citation resolves for every breed, both species, every life stage and an unknown animal
  for (const b of [...BREEDS.map(b => ({ breed: b.name, species: b.species })), { breed: 'Rabbit', species: 'other' as const }, { breed: 'Mixed or unknown breed', species: 'dog' as const }]) {
    for (const birthDate of ['2026-04-01', '2022-01-01', '2010-01-01', undefined]) carePlan({ ...luna, ...b, birthDate }, none, [], NOW);
  }
  assert.throws(() => noteQuote('Dental care', 'not in the note'), /no sentence/);
}

// --- journey: account, two pets, records, reminders, recommendations, history, log out and back in
async function journey() {
  accounts.useAccountsDatabase(`acc-${Date.now()}`);
  store.useDatabase(accounts.GUEST_DB + `-guest-${Date.now()}`);
  assert.deepEqual(Object.keys(accounts.signUpProblems({ name: '', email: 'x', password: 'short' })), ['name', 'email', 'password']);
  const acc = await accounts.createAccount({ name: 'Sam', email: 'Sam@Example.com', password: 'correct horse' });
  assert.equal(acc.email, 'sam@example.com');
  assert.notEqual(acc.hash, 'correct horse');
  await assert.rejects(accounts.createAccount({ name: 'Sam', email: 'sam@example.com', password: 'another one' }), /already exists/);
  await assert.rejects(accounts.logIn('sam@example.com', 'wrong password'), /don't match/);
  const ls = new Map<string, string>();
  const st = { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v), removeItem: (k: string) => void ls.delete(k) };
  accounts.setSession(st, acc.id);
  store.useDatabase((await accounts.dbNameFor(accounts.getSession(st)!))!);

  const rex = await savePetFromDraft({ ...emptyDraft(), name: 'Rex', species: 'dog', breed: 'Beagle', weight: '12', age: { mode: 'approx', years: 3, months: 0 } }, NOW);
  const mia = await savePetFromDraft({ ...emptyDraft(), name: 'Mia', species: 'cat', needs: ['meds'] }, NOW);
  assert.equal(await store.db.pets.count(), 2);
  assert.equal(await store.getSetting('currentPetId'), mia.id, 'the newest pet becomes current');
  assert.equal((await store.db.t('weights').where('petId').equals(rex.id).first())?.kg, 12, 'onboarding weight is the first weigh-in');
  await store.create('vaccinations', { petId: rex.id, name: 'Rabies', date: '2025-06-25', nextDue: '2026-06-25' });
  await store.create('medications', { petId: mia.id, name: 'Thyroid tablet', dose: '1/2 tablet', times: ['08:00'], everyNDays: 1, start: '2026-06-01' });
  await store.create('reminders', { petId: rex.id, title: 'Vet: annual check-up', type: 'vet', dueAt: new Date(2026, 5, 15, 8, 30).toISOString(), repeat: 'none', done: false });
  const data = { pets: await store.db.pets.toArray(), weights: await store.db.t('weights').toArray(), medications: await store.db.t('medications').toArray(),
    vaccinations: await store.db.t('vaccinations').toArray(), reminders: await store.db.t('reminders').toArray(), symptomChecks: [], skinScans: [], vets: [] };
  const due = computeAlerts(data, NOW).map(a => `${a.id.split(':')[0]}:${a.petId === rex.id ? 'rex' : 'mia'}`).sort();
  assert.deepEqual(due, ['med:mia', 'rem:rex', 'vax:rex', 'wnone:mia'], due.join());
  assert.ok(!tipIds(mia, { ...facts, medications: 1 }).includes('meds'));
  const history = (await store.db.t('activity').toArray()).map(a => a.summary).sort();
  assert.deepEqual(history, ['Added Mia', 'Added Rex, Beagle']);

  // log out, log back in: same database, same pets
  accounts.clearSession(st);
  assert.equal(accounts.getSession(st), null);
  const again = await accounts.logIn(' SAM@example.com ', 'correct horse');
  store.useDatabase((await accounts.dbNameFor(again.id))!);
  assert.deepEqual((await store.db.pets.toArray()).map(p => p.name).sort(), ['Mia', 'Rex']);

  // a second account on the same device sees none of it; adopting guest data copies the guest pets in
  store.useDatabase(accounts.GUEST_DB);
  await store.deleteAllData();
  await store.create('pets', { name: 'Guest dog', species: 'dog', breed: 'Pug', allergies: [], conditions: [] });
  const kim = await accounts.createAccount({ name: 'Kim', email: 'kim@example.com', password: 'kim password' }, { adoptGuest: true });
  store.useDatabase(kim.dbName);
  assert.deepEqual((await store.db.pets.toArray()).map(p => p.name), ['Guest dog']);
  await accounts.deleteAccount(kim.id);
  assert.equal((await accounts.listAccounts()).length, 1);
  store.useDatabase(accounts.GUEST_DB);
  await store.deleteAllData();
}
await journey();

// --- breed explorer: every dog and cat breed in the notes, nothing guessed
{
  assert.ok(BREED_ENTRIES.length >= 50 && new Set(BREED_ENTRIES.map(b => b.id)).size === BREED_ENTRIES.length, 'unique breeds');
  for (const b of BREEDS) assert.ok(BREED_ENTRIES.some(e => e.id === b.id && e.recognised), b.name);
  const chi = BREED_ENTRIES.find(b => b.name === 'Chihuahua')!;
  assert.notEqual(chi.size?.value, 'large', 'size comes from a phrase about the dog, not "large eyes"');
  assert.equal(BREED_ENTRIES.find(b => b.name === 'Yorkshire Terrier')?.size?.value, 'small');
  for (const b of BREED_ENTRIES) for (const f of [b.size, b.energy]) if (f) assert.ok(f.quote && b.notes.some(n => n.text.includes(f.quote!)), `${b.name}: quote is in the notes`);
  const lib = BREED_ENTRIES.find(b => b.name === 'Golden Retriever')!;
  assert.equal(lib.coat, undefined, 'library-only breeds have no coat field: shown as missing');
  assert.ok(filterBreeds({ species: 'cat' }).every(b => b.species === 'cat'));
  assert.ok(filterBreeds({ need: 'breathing' }).some(b => b.name === 'Pug'));
  const like = similarBreeds('samoyed');
  assert.ok(like.length > 0 && like.every(r => r.breed.species === 'dog' && r.reasons.length > 0));
}

// --- care guides: every note has a topic, the species filter keeps notes for any pet, and "ask" lands on the note
{
  for (const t of ['nutrition', 'grooming', 'dental', 'parasites', 'vaccinations', 'behaviour', 'senior', 'first-aid'] as const) assert.ok(findGuides({ topic: t }).length > 0, t);
  const catGuides = findGuides({ species: 'cat' });
  assert.ok(catGuides.every(g => !g.species || g.species === 'cat') && catGuides.some(g => g.doc.topic === 'Fleas and ticks'));
  assert.ok(findGuides({ q: 'ticks' }).some(g => g.doc.topic === 'Fleas and ticks'));
  for (const g of GUIDES) assert.equal(search(askAbout(g), 1, { species: g.species })[0]?.doc.topic, g.doc.topic, `ask lands on ${g.doc.topic}`);
}

// --- lost poster: only the contact details the owner chose
{
  const rex = { ...base, name: 'Rex', species: 'dog', breed: 'Beagle', microchip: '981000123', allergies: [], conditions: [] } as PetRec;
  const phoneOnly = lostPetPoster(rex, { lastSeen: 'Elm Park', markings: 'white chest', phone: '555 0100', microchip: false });
  assert.match(phoneOnly, /PLEASE call 555 0100/); assert.match(phoneOnly, /Markings: white chest/);
  assert.ok(!phoneOnly.includes('981000123') && !phoneOnly.includes('@'), 'microchip and email left off when not chosen');
  assert.match(lostPetPoster(rex, { lastSeen: 'x', email: 'jo@example.com', microchip: true }), /email jo@example\.com[\s\S]*|981000123/);
}

// --- V2.5 security and privacy: accounts, backups, XSS, photos, delete-all, service worker, no uploads
const walk = (dir: string): string[] => readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []));
const APP_SOURCES = [...walk('lib'), ...walk('components'), 'App.tsx', 'index.tsx'].map(f => [f, readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')] as const);
/** Everything this origin keeps: every IndexedDB database (all tables), plus the given storage maps. */
async function dumpStorage(...maps: Map<string, string>[]): Promise<string> {
  const out: Record<string, unknown> = {};
  for (const { name } of await indexedDB.databases()) {
    const d = new Dexie(name!); await d.open();
    for (const t of d.tables) out[`${name}/${t.name}`] = await t.toArray();
    d.close();
  }
  maps.forEach((m, i) => { out[`storage${i}`] = [...m]; });
  return JSON.stringify(out);
}
const mapStorage = (m: Map<string, string>) => ({
  getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k),
  key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; },
});

// triage carry-over: a torn nail is a vet visit even when the bleeding stopped; long nails stay home care
{
  const v2: SymptomModel = JSON.parse(readFileSync(new URL('../public/models/symptoms_v2.json', import.meta.url), 'utf8'));
  assert.equal(triage(v2, 'he\'s not bleeding heavily, the torn nail stopped after I held pressure for five minutes').result.urgencyLevel, UrgencyLevel.VetVisitSoon);
  assert.equal(triage(v2, 'her nails are long and click on the floor').result.urgencyLevel, UrgencyLevel.HomeCare);
  assert.equal(triage(v2, 'torn nail is bleeding heavily and won\'t clot').result.urgencyLevel, UrgencyLevel.Emergency);
}

// accounts: a salt per account, constant-time compare, wrong-password backoff, and the password stored nowhere
{
  accounts.useAccountsDatabase(`acc-sec-${Date.now()}`);
  const ls = new Map<string, string>(), ss = new Map<string, string>();
  const pw = 'Tr0ub4dor&3 secret';
  const a = await accounts.createAccount({ name: 'Ana', email: 'ana@example.com', password: pw });
  const b = await accounts.createAccount({ name: 'Ben', email: 'ben@example.com', password: pw });
  assert.notEqual(a.salt, b.salt, 'each account has its own salt');
  assert.notEqual(a.hash, b.hash, 'same password, different hashes');
  assert.equal(a.salt.length, 32); assert.equal(a.iterations, 210_000);
  assert.ok(accounts.sameDigest('ab12', 'ab12') && !accounts.sameDigest('ab12', 'ab13') && !accounts.sameDigest('ab12', 'ab12ff'));
  assert.deepEqual([0, 1, 2, 3, 4, 5, 20].map(accounts.backoffSeconds), [0, 0, 0, 5, 10, 20, 900]);
  const t0 = new Date(2026, 5, 15, 9, 0);
  for (let i = 0; i < 3; i++) await assert.rejects(accounts.logIn('ana@example.com', 'wrong guess', t0), /don't match/);
  await assert.rejects(accounts.logIn('ana@example.com', pw, t0), /Too many wrong passwords\. Try again in 5 seconds/, 'locked: even the right password waits');
  const ok = await accounts.logIn('ana@example.com', pw, new Date(t0.getTime() + 6000));
  assert.equal(ok.failedLogins, 0);
  const reset = (await accounts.getAccount(a.id))!;
  assert.ok(reset.failedLogins === 0 && reset.lockedUntil === undefined, 'a good login resets the count');
  await assert.rejects(accounts.logIn('nobody@example.com', pw, t0), /don't match/, 'unknown email: same message');
  // a pet in Ana's database, a session, then walk every database and both storages for the password
  accounts.setSession(mapStorage(ls), a.id);
  store.useDatabase(a.dbName);
  await store.create('pets', { name: 'Pip', species: 'cat', breed: 'Siamese', allergies: [], conditions: [] });
  const all = await dumpStorage(ls, ss);
  assert.ok(all.includes('Pip') && all.includes(a.hash), 'the walk sees the accounts and the pets');
  assert.ok(!all.includes(pw) && !all.includes(JSON.stringify(pw).slice(1, -1)), 'the password is stored nowhere');
  assert.ok(!all.includes(Buffer.from(pw).toString('hex')) && !all.includes(Buffer.from(pw).toString('base64')), 'not even encoded');

  // "Delete all my data": tables, settings, audit, petguide keys in both storages, and saved models when asked
  ls.set('petguide.installDismissed', '1'); ls.set('petguide.theme', 'dark'); ls.set('other.app', 'x'); ss.set('petguide.ask', 'how do I trim nails');
  const cacheStore = new Map<string, unknown>([['petguide-models', {}], ['petguide-shell-abc', {}]]);
  (globalThis as { caches?: unknown }).caches = { delete: async (n: string) => cacheStore.delete(n) };
  await store.setSetting('currentPetId', 'x');
  await store.deleteAllData(mapStorage(ls), { session: mapStorage(ss), cacheNames: ['petguide-models'] });
  delete (globalThis as { caches?: unknown }).caches;
  const d = new Dexie(a.dbName); await d.open();
  for (const t of d.tables) assert.equal(await t.count(), 0, `${t.name} is empty after delete-all`);
  d.close();
  assert.deepEqual([...ls.keys()].sort(), ['other.app', 'petguide.session', 'petguide.theme'], 'only sign-in, theme and other apps\' keys stay');
  assert.equal(ss.size, 0);
  assert.deepEqual([...cacheStore.keys()], ['petguide-shell-abc'], 'saved models removed; the app shell (no personal data) stays');
  assert.ok(!(await dumpStorage(ls, ss)).includes('Pip'), 'no trace of the pet anywhere');
  await accounts.deleteAccount(a.id); await accounts.deleteAccount(b.id);
}

// backups: strict shape, size caps, atomic. A bad file changes nothing; script-tag names restore as plain text.
{
  store.useDatabase(`restore-${Date.now()}`);
  const keep = await store.create('pets', { name: 'Keeper', species: 'dog', breed: 'Pug', allergies: [], conditions: [] });
  const ts = NOW.toISOString();
  const pet = { id: 'p1', createdAt: ts, updatedAt: ts, name: '<script>alert(1)</script>', species: 'dog', breed: '<img src=x onerror=alert(1)>', allergies: [], conditions: [], notes: '"><svg onload=alert(1)>' };
  const make = async (data: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    ({ app: 'petguide', schemaVersion: 2, exportedAt: ts, checksum: await store.sha256(store.canonical(data)), data, ...extra });
  const before = await dumpStorage();
  const bad: [string, unknown, RegExp][] = [
    ['not an object', 'petguide', /not a PetGuide backup/],
    ['extra top-level key', await make({ pets: [pet] }, { evil: 1 }), /Unexpected field/],
    ['unknown table', await make({ pets: [pet], users: [] }), /Unknown kind of record/],
    ['table not a list', await make({ pets: { 0: pet } }), /not a list/],
    ['unknown field', await make({ pets: [{ ...pet, isAdmin: true }] }), /unknown field "isAdmin"/],
    ['__proto__ field', JSON.parse(`{"app":"petguide","schemaVersion":2,"exportedAt":"${ts}","checksum":"x","data":{"pets":[{"__proto__":{"polluted":true}}]}}`), /unknown field "__proto__"/],
    ['wrong type', await make({ pets: [{ ...pet, neutered: 'yes' }] }), /neutered: must be true or false/],
    ['nested object in text', await make({ pets: [{ ...pet, notes: { a: 1 } }] }), /notes: must be text/],
    ['over-long text', await make({ pets: [{ ...pet, breed: 'x'.repeat(5000) }] }), /breed: must be text up to 2000/],
    ['over-long notes', await make({ pets: [{ ...pet, notes: 'x'.repeat(20_001) }] }), /notes: must be text up to 20000/],
    ['huge list', await make({ pets: [{ ...pet, allergies: Array(500).fill('a') }] }), /allergies: must be a list of up to 50/],
    ['huge list item', await make({ pets: [{ ...pet, allergies: ['a'.repeat(2001)] }] }), /allergies: must be a list of up to 50/],
    ['svg photo', await make({ pets: [{ ...pet, photo: 'data:image/svg+xml;base64,PHN2Zz4=' }] }), /photo: must be a small JPEG/],
    ['script url photo', await make({ pets: [{ ...pet, photo: 'javascript:alert(1)' }] }), /photo: must be a small JPEG/],
    ['oversized photo', await make({ pets: [{ ...pet, photo: `data:image/jpeg;base64,${'A'.repeat(400_000)}` }] }), /photo: must be a small JPEG/],
    ['too many records', await make({ activity: Array.from({ length: 50_001 }, (_, i) => ({ id: `a${i}` })) }), /more than 50000 records/],
    ['bad version', await make({ pets: [pet] }, { schemaVersion: '2' }), /schema version/],
    ['tampered', { ...(await make({ pets: [pet] })), data: { pets: [{ ...pet, name: 'Changed' }] } }, /Checksum mismatch/],
    ['valid pet, then a broken record in a later table', await make({ pets: [pet], carePrefs: [{ id: 'c', createdAt: ts, updatedAt: ts, petId: 'p1', itemId: 'x', decision: 'maybe' }] }), /Decision/],
    ['orphan record', await make({ weights: [{ id: 'w', createdAt: ts, updatedAt: ts, petId: 'ghost', date: '2026-06-01', kg: 3 }] }), /isn't in the backup/],
  ];
  for (const [what, raw, why] of bad) {
    const r = await store.importBackup(raw, { dryRun: false });
    assert.ok(!r.ok && r.errors.some(e => why.test(e)), `${what}: ${r.errors.join(' | ')}`);
  }
  assert.equal(await dumpStorage(), before, 'no rejected file changed anything');
  assert.equal(({} as Record<string, unknown>).polluted, undefined, 'no prototype pollution');
  // the file-size cap is checked before parsing
  assert.match((store.parseBackup('x'.repeat(store.MAX_BACKUP_BYTES + 1)) as { error: string }).error, /too large/);
  assert.match((store.parseBackup('{not json') as { error: string }).error, /isn't a PetGuide backup/);
  // script-tag names are just names: restored byte for byte, rendered by React and on the poster as text
  const good = await store.importBackup(await make({ pets: [pet] }), { dryRun: false });
  assert.ok(good.ok, good.errors.join());
  const back = (await store.db.pets.get('p1'))!;
  assert.equal(back.name, '<script>alert(1)</script>');
  assert.ok(await store.db.pets.get(keep.id), 'restore merges; nothing else deleted');
  const html = renderToStaticMarkup(createElement('p', null, back.name, ' ', back.breed, ' ', back.notes));
  assert.ok(!html.includes('<script') && !html.includes('<img') && !html.includes('<svg') && html.includes('&lt;script&gt;'), html);
  const poster = lostPetPoster(back as unknown as PetRec, { lastSeen: '<b>park</b>', phone: '555' });
  assert.ok(poster.includes('<script>alert(1)</script> is a <img src=x onerror=alert(1)> dog.'), 'poster text is the literal text');
  assert.ok(!renderToStaticMarkup(createElement('pre', null, poster)).includes('<script'), 'and renders escaped');
  await store.deleteAllData();
}

// XSS review, as code: no HTML sinks, and every link built from typed text is a fixed prefix plus sanitised text
{
  for (const [f, src] of APP_SOURCES) {
    assert.ok(!/dangerouslySetInnerHTML|\.innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(/.test(src), `${f}: HTML sink`);
    for (const m of src.matchAll(/href=\{(`[^`]*`|[^}`]*)\}/g)) assert.ok(/^`tel:\$\{\w+\.phone\.replace\(\/\[\^\\d\+\]\/g, ''\)\}`$|^l\.uri$|^import\.meta\.env\.BASE_URL$/.test(m[1]), `${f}: unexpected link ${m[1]}`);
  }
  const vets = readFileSync(new URL('../components/NearbyVetFinder.tsx', import.meta.url), 'utf8');
  assert.ok(vets.includes('const q = encodeURIComponent(query);') && /uri: `https:\/\//.test(vets), 'map links: fixed https prefix, encoded search');
  assert.ok(!/\.uri\s*=|uri: query|uri: `\$\{/.test(vets), 'no link starts with typed text');
  const poster = readFileSync(new URL('../components/LostAndFound.tsx', import.meta.url), 'utf8');
  assert.ok(poster.includes('g.fillText(') && !poster.includes('<foreignObject'), 'the poster image is drawn as canvas text');
}

// photos: type and size before decoding, a dimension cap after, and nothing in the app can upload anything
{
  const { photoProblem, decodePhoto, MAX_PHOTO_BYTES } = await import('../lib/photo.ts');
  assert.equal(photoProblem({ type: 'image/jpeg', size: 1000 }), undefined);
  assert.equal(photoProblem({ type: '', size: 1000, name: 'IMG_1.JPG' }), undefined, 'no type: the name decides');
  for (const f of [{ type: 'image/svg+xml', size: 10 }, { type: 'text/html', size: 10 }, { type: '', size: 10, name: 'x.html' }]) assert.match(photoProblem(f)!, /isn't a photo/);
  assert.match(photoProblem({ type: 'image/png', size: MAX_PHOTO_BYTES + 1 })!, /too large/);
  assert.match(photoProblem({ type: 'image/png', size: 0 })!, /empty/);
  let decoded = 0, closed = 0;
  const g = globalThis as { createImageBitmap?: unknown };
  g.createImageBitmap = async () => { decoded++; return { width: 20_000, height: 20_000, close: () => { closed++; } }; };
  await assert.rejects(decodePhoto(new Blob(['<svg onload=alert(1)>'], { type: 'image/svg+xml' })), /isn't a photo/);
  assert.equal(decoded, 0, 'a refused type is never decoded');
  await assert.rejects(decodePhoto(new Blob(['x'], { type: 'image/png' })), /too large to open/);
  assert.equal(closed, 1, 'an oversized bitmap is released');
  delete g.createImageBitmap;
  // network: the only requests in the app are GETs/HEADs for the model files on this origin (the CSP enforces it too)
  for (const [f, src] of APP_SOURCES) {
    assert.ok(!/XMLHttpRequest|sendBeacon|new WebSocket|new EventSource|navigator\.share\(\{[^}]*url/.test(src), `${f}: network API`);
    for (const m of src.matchAll(/\bfetch\(([^,)]*)/g)) assert.ok(/models\/|^url$|^onnxUrl\(task$/.test(m[1]), `${f}: unexpected fetch(${m[1]})`);
    assert.ok(!/fetch\([^;]*(method: '(POST|PUT|PATCH|DELETE)'|body:)/.test(src), `${f}: request with a body`);
  }
  const cfg = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');
  for (const d of ["default-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"]) assert.ok(cfg.includes(d), `CSP has ${d}`);
  assert.ok(!cfg.includes("'unsafe-inline'") && !cfg.includes("'unsafe-eval'"), 'CSP: no unsafe-inline or unsafe-eval');
}

// service worker: same-origin GETs only, model files never stored by it, old versions removed, saved models kept
{
  const src = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const on: Record<string, (e: unknown) => void> = {};
  const cacheStore = new Map<string, Map<string, unknown>>([['petguide-shell-old', new Map()], ['petguide-models', new Map()], ['other', new Map()]]);
  const open = async (n: string) => {
    if (!cacheStore.has(n)) cacheStore.set(n, new Map());
    const m = cacheStore.get(n)!;
    return { addAll: async (u: string[]) => u.forEach(x => m.set(x, 1)), put: async (req: { url: string }, res: unknown) => void m.set(req.url, res) };
  };
  const fakeCaches = { open, keys: async () => [...cacheStore.keys()], delete: async (n: string) => cacheStore.delete(n), match: async () => undefined };
  const fetched: string[] = [];
  const res = { status: 200, type: 'basic', clone() { return this; }, headers: new Headers() };
  const self = { __PRECACHE: ['/', '/assets/a.js'], __VERSION: 'v2', addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} } };
  runInNewContext(src, { self, caches: fakeCaches, location: { origin: 'https://pet.test' }, URL, Response, fetch: async (r: { url: string }) => { fetched.push(r.url); return res; } });
  const wait = async (f: (e: unknown) => void, e: Record<string, unknown>) => { let p: unknown; f({ ...e, waitUntil: (x: unknown) => { p = x; } }); await p; };
  await wait(on.install, {});
  await wait(on.activate, {});
  assert.deepEqual([...cacheStore.keys()].sort(), ['petguide-models', 'petguide-shell-v2'], 'old versions removed, saved models kept');
  const req = (url: string, method = 'GET') => ({ url, method, mode: 'cors', headers: new Headers() });
  const send = async (r: ReturnType<typeof req>) => { let p: Promise<unknown> | undefined; on.fetch({ request: r, respondWith: (x: Promise<unknown>) => { p = x; } }); if (p) await p; await new Promise(r => setTimeout(r, 0)); return !!p; };
  assert.equal(await send(req('https://www.openstreetmap.org/search?query=vet')), false, 'cross-origin is not touched');
  assert.equal(await send(req('https://pet.test/x', 'POST')), false, 'only GET');
  assert.equal(await send(req('https://pet.test/models/skin.onnx')), true);
  assert.equal(await send(req('https://pet.test/assets/b.js')), true);
  const shell = cacheStore.get('petguide-shell-v2')!;
  assert.ok(shell.has('https://pet.test/assets/b.js') && !shell.has('https://pet.test/models/skin.onnx'), 'static files kept, model files left to the page');
  assert.ok(![...shell.keys()].some(k => !k.startsWith('/') && !k.startsWith('https://pet.test/')), 'nothing cross-origin cached');
  // under a sub-path every page is the shell cached at the base
  const asked: unknown[] = [];
  const self2 = { __PRECACHE: ['/PetGuide-AI/'], __VERSION: 'v3', __BASE: '/PetGuide-AI/', addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} } };
  runInNewContext(src, { self: self2, caches: { ...fakeCaches, match: async (k: unknown, o: unknown) => { asked.push([k, o]); return 'shell'; } }, location: { origin: 'https://pet.test' }, URL, Response, fetch });
  let page: unknown;
  on.fetch({ request: { url: 'https://pet.test/PetGuide-AI/health-log', method: 'GET', mode: 'navigate', headers: new Headers() }, respondWith: (x: Promise<unknown>) => { page = x; } });
  assert.equal(await page, 'shell');
  assert.equal(JSON.stringify(asked[0]), JSON.stringify(['/PetGuide-AI/', { cacheName: 'petguide-shell-v3' }]), 'navigation served from the shell at the base');
}

// --- legacy data: everything older versions wrote opens, shows, edits, exports and restores (V2.6 regression check).
// scripts/fixtures/legacy.json was produced by running the old versions' own lib/db.ts: the released main (3ac60de,
// Dexie schema 1) and the last V2.4 commit (a71ab9e, schema 2: carePrefs, activity, needs, quarterly). It holds what
// those versions accepted and V2.5 refused: notes and a kept symptom description over 2,000 characters.
{
  type Legacy = { dexieVersion: number; backup: store.Backup; raw: Record<string, { id: string }[]> };
  const legacy = JSON.parse(readFileSync(new URL('./fixtures/legacy.json', import.meta.url), 'utf8')) as Record<'v1' | 'v24', Legacy>;
  const V1 = { pets: 'id, name, species, updatedAt', weights: 'id, petId, date, [petId+date]', meals: 'id, petId, date', medications: 'id, petId, start',
    vaccinations: 'id, petId, nextDue', vetVisits: 'id, petId, date', reminders: 'id, petId, dueAt, done', symptomChecks: 'id, petId, createdAt',
    skinScans: 'id, petId, createdAt', breedScans: 'id, petId, createdAt', feedback: 'id, task, createdAt', vets: 'id, petId',
    plans: 'id, petId, createdAt', activity: 'id, petId, createdAt', settings: 'key', audit: '++seq, table, recordId, at' };
  const strip = (d: store.Backup['data']) => JSON.stringify(Object.fromEntries(Object.entries(d).map(([t, rows]) => [t, (rows as { updatedAt?: string }[]).map(({ updatedAt: _u, ...r }) => r)])));
  for (const v of ['v1', 'v24'] as const) {
    const { dexieVersion, backup, raw } = legacy[v];
    assert.ok((raw.pets as unknown as PetRec[]).some(p => (p.notes?.length ?? 0) > 2000), 'fixture has the long notes');
    // 1. the backup file that version exported restores, every record, unchanged
    store.useDatabase(`legacy-file-${v}-${Date.now()}`);
    const r = await store.importBackup(backup, { dryRun: false });
    assert.ok(r.ok, `${v} backup restores: ${r.errors.join(' | ')}`);
    for (const t of TABLES) assert.deepEqual(await store.db.t(t).toArray(), (backup.data[t] ?? []).sort((a, b) => ((a as { id: string }).id < (b as { id: string }).id ? -1 : 1)), `${v} ${t} restored as written`);
    // 2. that version's database on disk: the current app opens (upgrades) it, reads every row as stored, edits every row
    const name = `legacy-disk-${v}-${Date.now()}`;
    const old = new Dexie(name);
    old.version(1).stores(V1);
    if (dexieVersion >= 2) old.version(2).stores({ carePrefs: 'id, petId, itemId' });
    await old.open();
    for (const [t, rows] of Object.entries(raw)) await old.table(t).bulkAdd(rows);
    old.close();
    const db = store.useDatabase(name);
    await db.open();
    assert.equal(db.verno, store.SCHEMA_VERSION, `${v} database upgraded`);
    for (const t of TABLES) for (const row of raw[t] ?? []) {
      assert.deepEqual(await db.t(t).get(row.id), row, `${v} ${t} reads back as stored`);
      await store.update(t, row.id, {}); // throws if the record is refused
    }
    const pet = (raw.pets as unknown as PetRec[]).find(p => p.notes)!;
    const edited = await store.update('pets', pet.id, { name: 'Biscuit II' });
    assert.equal(edited.notes, pet.notes, `${v} editing the pet keeps its long notes`);
    // 3. its export restores into a fresh database with nothing lost
    const exp = await store.exportBackup();
    store.useDatabase(`legacy-again-${v}-${Date.now()}`);
    assert.ok((await store.importBackup(exp, { dryRun: false })).ok, `${v} export of legacy data restores`);
    assert.equal(strip((await store.exportBackup()).data), strip(exp.data), `${v} round trip loses nothing`);
  }
  // a field no version wrote (a record changed by hand) never blocks an edit: left out, recorded in the audit log, not exported
  const db = store.useDatabase(`legacy-unknown-${Date.now()}`);
  const ts = NOW.toISOString();
  await db.pets.add({ id: 'hand', createdAt: ts, updatedAt: ts, name: 'Pip', species: 'cat', breed: 'Mixed', allergies: [], conditions: [], favouriteToy: 'mouse', vetNotes: null } as unknown as PetRec);
  assert.equal((await store.exportBackup()).data.pets?.some(p => 'favouriteToy' in (p as object)), false, 'unknown fields are not exported');
  assert.equal((await store.update('pets', 'hand', { breed: 'Siamese' })).breed, 'Siamese');
  assert.ok(!('favouriteToy' in (await db.pets.get('hand'))!), 'unknown field left out on edit');
  assert.match((await db.audit.where('recordId').equals('hand').last())!.summary!, /dropped unknown favouriteToy/);
  // ...and the strict restore checks still refuse hostile versions of a real legacy backup
  const base = legacy.v1.backup;
  const resign = async (data: store.Backup['data']) => ({ ...base, data, checksum: await store.sha256(store.canonical(data)) });
  const withPet = (patch: Record<string, unknown>) => resign({ ...base.data, pets: [{ ...(base.data.pets![0] as object), ...patch }, ...base.data.pets!.slice(1)] });
  const hostile: [string, unknown, RegExp][] = [
    ['unknown field', await withPet({ isAdmin: true }), /unknown field "isAdmin"/],
    ['__proto__', JSON.parse(JSON.stringify(await withPet({})).replace('"name":', '"__proto__":{"polluted":1},"name":')), /unknown field "__proto__"/],
    ['wrong type', await withPet({ neutered: 'yes' }), /neutered: must be true or false/],
    ['oversized notes', await withPet({ notes: 'x'.repeat(20_001) }), /notes: must be text up to 20000/],
    ['script url photo', await withPet({ photo: 'javascript:alert(1)' }), /photo: must be a small JPEG/],
  ];
  store.useDatabase(`legacy-hostile-${Date.now()}`);
  for (const [what, raw, why] of hostile) {
    const r = await store.importBackup(raw, { dryRun: false });
    assert.ok(!r.ok && r.errors.some(e => why.test(e)), `legacy ${what}: ${r.errors.join(' | ')}`);
  }
  assert.equal(await store.db.pets.count(), 0, 'hostile legacy files wrote nothing');
  assert.equal(({} as Record<string, unknown>).polluted, undefined, 'no prototype pollution');
}

// --- the intro (welcome video screen) is frozen: these files must not change. Update only on purpose.
const INTRO: Record<string, string> = {
  'components/Welcome.tsx': '6006c139f5dfd923ff0fca57027141779f857710f32a393ac52c9c0cd78fd225',
  'components/icons/PawPrintIcon.tsx': '931804a5ea6b142aa5735cc1da51c2fe3c3f20a809e057bd9cf9b4dbda6f4a94',
  'public/media/welcome.mp4': '262a19d2060d28790f6b31ae210ec2fc9b23070730be65b37debdfde12f23c4e',
  'public/media/welcome-poster.jpg': '58d17efee110dbd49df3e7421111fc532e6e5d82d06896b6bcda48681a170dc1',
};
for (const [f, want] of Object.entries(INTRO)) {
  assert.equal(createHash('sha256').update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex'), want, `intro file changed: ${f}`);
}
// ...and so are the shared styles it renders with: its token block in index.css and its fade-in animation.
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const introCss = css.slice(css.indexOf('/* intro:start'), css.indexOf('/* intro:end */'));
assert.ok(css.includes('/* intro:start') && introCss.length > 0, 'index.css intro block is missing');
assert.equal(createHash('sha256').update(introCss).digest('hex'), INTRO_CSS_SHA, 'index.css intro block changed');
const tw = (await import('../tailwind.config.js')).default;
assert.deepEqual(tw.theme.extend.keyframes['fade-in'], { from: { opacity: '0' }, to: { opacity: '1' } });
assert.equal(tw.theme.extend.animation['fade-in'], 'fade-in 0.4s ease-out both');

// --- Ledger colours: every text/fill pair the screens use reaches WCAG AA (4.5:1) in light and dark mode
{
  const { PALETTE } = await import('../tailwind.config.js') as { PALETTE: Record<'light' | 'dark', Record<string, string | string[]>> };
  const STEP = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const NAME: Record<string, string> = { slate: 'n', brand: 'accent', peach: 'accent', sky: 'accent', violet: 'accent', red: 'red', green: 'green', amber: 'amber' };
  // A colour as the screens name it: 'surface', 'white' (= surface), 'slate-600', 'brand-50'...
  const hex = (mode: 'light' | 'dark', c: string) => {
    const p = PALETTE[mode];
    if (c === 'white') return p.surface as string;
    if (!c.includes('-')) return p[c] as string;
    const [scale, step] = c.split('-');
    return (p[NAME[scale]] as string[])[STEP.indexOf(+step)];
  };
  const PAIRS: [string, string[]][] = [
    ['slate-900', ['surface', 'canvas', 'raised', 'slate-100', 'slate-200']],
    ['slate-800', ['surface', 'canvas', 'raised']],
    ['slate-700', ['surface', 'canvas', 'raised', 'slate-100', 'slate-200']],
    ['slate-600', ['surface', 'canvas', 'raised', 'slate-100', 'brand-50']],
    ['slate-500', ['surface', 'canvas', 'raised', 'slate-50', 'slate-100']],
    ['brand-700', ['surface', 'canvas', 'raised', 'brand-50', 'brand-100', 'peach-100']],
    ['brand-600', ['surface', 'canvas', 'brand-50']],
    ['peach-700', ['surface', 'peach-50', 'peach-100']],
    ['white', ['brand-500', 'brand-600', 'brand-700', 'peach-600', 'red-600', 'red-700', 'slate-900']],
    ['red-700', ['surface', 'canvas', 'red-50', 'red-100']],
    ['red-800', ['surface', 'red-50', 'red-100']],
    ['amber-800', ['surface', 'amber-50', 'amber-100']],
    ['green-700', ['surface', 'green-50', 'green-100']],
    ['sky-700', ['surface', 'sky-100']],
  ];
  for (const mode of ['light', 'dark'] as const)
    for (const [fg, bgs] of PAIRS) for (const bg of bgs) {
      const r = ratio(hex(mode, fg), hex(mode, bg));
      assert.ok(r >= 4.5, `${mode}: text-${fg} on bg-${bg} is ${r.toFixed(2)}:1, below 4.5`);
    }
  // Ledger's shared values: accent and error colour (Smart-Snack-Predictor frontend/scripts/ledger_contrast.py).
  assert.deepEqual([hex('light', 'brand-600'), hex('dark', 'brand-600'), hex('light', 'red-600'), hex('dark', 'red-600')], ['#B4520E', '#F08942', '#B42318', '#FF8A7A']);
}

console.log('check: all assertions passed');
