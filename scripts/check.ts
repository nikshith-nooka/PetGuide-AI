// `npm run check`: one runnable check for the non-trivial offline logic (plain node; fake-indexeddb stands in for the browser DB).
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { charWbNgrams, classify, findRedFlags, tokenize, triage, type SymptomModel } from '../lib/symptomModel.ts';
import { cupsText, nutritionPlan, rer } from '../lib/nutrition.ts';
import { search } from '../lib/retrieval.ts';
import { UrgencyLevel } from '../types.ts';
import * as store from '../lib/db.ts';
import { ValidationError, ageOf, lifeStageOf, problems, type PetRec } from '../lib/schema.ts';
import { computeAlerts, lastDoseDue, nextDue, type AlertInput } from '../lib/alerts.ts';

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

// --- age and life stage (fixed clock)
const NOW = new Date(2026, 5, 15, 9, 0); // 15 Jun 2026 09:00 local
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
assert.equal(new Date(nextDue(new Date(2026, 0, 31, 9).toISOString(), 'weekly')!).getDate(), 7);
assert.equal(nextDue(NOW.toISOString(), 'none'), undefined);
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

  // single delete + undo
  const snap1 = await store.remove('weights', wt.id);
  assert.equal(await store.db.t('weights').count(), 0);
  await store.restore(snap1);
  assert.equal(await store.db.t('weights').count(), 1);

  // backup round trip, taken before the cascade
  const backup = await store.exportBackup();
  assert.equal(backup.schemaVersion, store.SCHEMA_VERSION);
  const tampered = JSON.parse(JSON.stringify(backup));
  tampered.data.weights[0].kg = 99;
  assert.match((await store.importBackup(tampered)).errors[0], /Checksum/);
  assert.match((await store.importBackup({ ...backup, schemaVersion: 99 })).errors[0], /schema version 99/);
  assert.match((await store.importBackup({ foo: 1 })).errors[0], /not a PetGuide backup/);

  // cascade delete removes every child, clears the current pet; undo restores all of it
  const snap = await store.deletePet(rex.id);
  for (const t of ['pets', 'weights', 'medications', 'vets'] as const) assert.equal(await store.db.t(t).count(), 0, t);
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

console.log('check: all assertions passed');
