// Per-pet care plan. Pure: give it the pet, its records, the owner's earlier answers and a clock; get back items
// that each say why they are there and where the advice comes from. Sources are the built-in care notes
// (data/vetKnowledge.ts, quoted word for word) and the breed notes (data/breeds.ts); nothing else.
// Routines only, never a diagnosis. Tested in scripts/check.ts.
import type { FeatureView } from '../types.ts';
import type { CarePrefRec, PetRec, ReminderRec, VaccinationRec, VetVisitRec, WeightRec } from './schema.ts';
import { ageOf, fmtKg, lifeStageOf } from './schema.ts';
import { careTips } from './personalize.ts';
import { needLabel } from './onboarding.ts';
import { BREEDS, type CoatType } from '../data/breeds.ts';
import { VET_KNOWLEDGE } from '../data/vetKnowledge.ts';

const DAY = 86_400_000;

export type Area = 'vaccines' | 'parasites' | 'dental' | 'grooming' | 'exercise' | 'checkups' | 'weight' | 'setup';
export interface Source { kind: 'note' | 'breed' | 'profile'; label: string; quote?: string }
export interface PlanReminder { title: string; type: ReminderRec['type']; repeat: ReminderRec['repeat']; dueAt: string }
export interface PlanItem {
  id: string; area: Area; title: string; why: string; source: Source;
  reminder?: PlanReminder; view?: FeatureView; action?: string;
  status: 'suggested' | 'accepted' | 'covered' | 'dismissed';
  /** Lower is shown first. */
  priority: number;
  /** What PetGuide changed because of the owner's own history, in words. */
  learned?: string;
}
export interface PlanFacts {
  weights: WeightRec[]; vaccinations: VaccinationRec[]; reminders: ReminderRec[]; vetVisits: VetVisitRec[];
  medications: number; hasVet: boolean;
}

/** The sentence of a built-in care note that contains `phrase`. Throws if the note or phrase is missing, so a
 *  citation can never drift from the text it cites (scripts/check.ts builds plans for every species). */
export function noteQuote(topic: string, phrase: string): Source {
  const doc = VET_KNOWLEDGE.find(d => d.topic === topic);
  const sentence = doc?.text.split(/(?<=\.)\s+/).find(s => s.includes(phrase));
  if (!sentence) throw new Error(`care note "${topic}" has no sentence with "${phrase}"`);
  return { kind: 'note', label: `Care note: ${topic}`, quote: sentence };
}

// Words in a reminder title that mean an area is already looked after.
const AREA_WORDS: Partial<Record<Area, RegExp>> = {
  vaccines: /vaccin|booster|jab|shot/i, parasites: /flea|tick|worm|parasite|heartworm/i, dental: /teeth|tooth|dental/i,
  grooming: /brush|groom|nail|claw|coat|bath/i, exercise: /walk|play|exercise/i, checkups: /check[- ]?up|vet visit|vet appointment/i,
  weight: /weigh/i,
};
// A vet appointment is a check-up and a vaccination reminder is about vaccines whatever the title says ("dental check"
// is not tooth brushing); other reminders go by their words.
const areaOf = (r: ReminderRec): Area | undefined =>
  r.type === 'vet' ? 'checkups' : r.type === 'vaccination' ? 'vaccines'
    : (Object.keys(AREA_WORDS) as Area[]).find(a => AREA_WORDS[a]!.test(r.title)) ?? (r.type === 'grooming' ? 'grooming' : undefined);

const longDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const at = (now: Date, days: number, hour = 9) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, 0).toISOString();
const COAT: Record<CoatType, { how: string; repeat: ReminderRec['repeat']; phrase: string }> = {
  short: { how: 'a weekly brush', repeat: 'weekly', phrase: 'Short coats need a weekly' },
  wire: { how: 'a weekly brush', repeat: 'weekly', phrase: 'Short coats need a weekly' },
  double: { how: 'brushing several times a week, daily while shedding', repeat: 'weekly', phrase: 'double coats' },
  long: { how: 'daily combing to the skin', repeat: 'daily', phrase: 'long and silky coats need daily combing' },
  silky: { how: 'daily combing to the skin', repeat: 'daily', phrase: 'long and silky coats need daily combing' },
  hairless: { how: 'gentle skin care rather than brushing', repeat: 'weekly', phrase: 'Brushing removes loose hair' },
};

/** "Luna is a 14-year-old cat" / "Rex is a 4-month-old Beagle puppy" / "Bun is a pet" when nothing is known. */
export function describe(pet: PetRec, now = new Date()): string {
  const a = ageOf(pet.birthDate, now);
  const stage = lifeStageOf(pet.species, pet.birthDate, now);
  const kind = pet.species === 'other' ? 'pet' : pet.species;
  const young = stage === 'young' || stage === 'growing';
  const noun = young && pet.species !== 'other' ? (pet.species === 'cat' ? 'kitten' : 'puppy') : kind;
  const breed = BREEDS.find(b => b.name === pet.breed);
  const age = a ? (a.years ? `${a.years}-year-old ` : `${a.months}-month-old `) : '';
  return `${pet.name} is a${/^(8|11|18)\b|^[aeiou]/i.test(age || (breed?.name ?? noun)) ? 'n' : ''} ${age}${breed ? `${breed.name} ` : ''}${noun}`;
}

export function carePlan(pet: PetRec, f: PlanFacts, prefs: CarePrefRec[], now = new Date()): PlanItem[] {
  const n = pet.name;
  const who = describe(pet, now);
  const stage = lifeStageOf(pet.species, pet.birthDate, now);
  const young = stage === 'young' || stage === 'growing';
  const breed = BREEDS.find(b => b.name === pet.breed);
  const dogOrCat = pet.species === 'dog' || pet.species === 'cat';
  const today = now.toISOString().slice(0, 10);
  const items: Omit<PlanItem, 'status'>[] = [];
  const add = (i: Omit<PlanItem, 'status'>) => items.push(i);

  // ---- vaccinations: course for the young, records for adults, overdue boosters
  if (dogOrCat) {
    const vaxNote = pet.species === 'dog' ? 'Vaccinations for dogs' : 'Vaccinations for cats';
    const latest = new Map<string, VaccinationRec>();
    for (const v of f.vaccinations) { const k = v.name.toLowerCase(); if (!latest.has(k) || latest.get(k)!.date < v.date) latest.set(k, v); }
    const overdue = [...latest.values()].filter(v => v.nextDue && v.nextDue < today);
    for (const v of overdue) add({ id: `vax-overdue:${v.name.toLowerCase()}`, area: 'vaccines', priority: 0,
      title: `${v.name} booster is overdue`, why: `${n}'s ${v.name} record says the next dose was due on ${longDate(v.nextDue!)}. Book it with your vet.`,
      source: noteQuote(vaxNote, pet.species === 'dog' ? 'boosters every 1-3 years' : 'Core cat vaccines'),
      reminder: { title: `Book ${n}'s ${v.name} booster`, type: 'vaccination', repeat: 'none', dueAt: at(now, 1) } });
    if (young && f.vaccinations.length < 3) add({ id: 'vax-course', area: 'vaccines', priority: 1,
      title: `${n}'s first vaccination course`, why: `Because ${who}, a course of injections a few weeks apart is usual. ${f.vaccinations.length ? `You've logged ${f.vaccinations.length} so far.` : 'None are logged yet.'}`,
      source: noteQuote(vaxNote, pet.species === 'dog' ? 'Puppies usually get a series' : 'Kittens start at 6-8 weeks'),
      reminder: { title: `Book ${n}'s next vaccination`, type: 'vaccination', repeat: 'none', dueAt: at(now, 7) } });
    else if (!young && f.vaccinations.length === 0) add({ id: 'vax-records', area: 'vaccines', priority: 3,
      title: `Check ${n}'s vaccinations are up to date`, why: `No vaccinations are logged for ${n}. Adult ${pet.species}s get boosters every few years, so ask your vet what is due and add it under Health records.`,
      source: noteQuote(vaxNote, pet.species === 'dog' ? 'boosters every 1-3 years' : 'Core cat vaccines'),
      reminder: { title: `Ask the vet which vaccinations ${n} needs`, type: 'vet', repeat: 'none', dueAt: at(now, 7) } });
  }

  // ---- parasite prevention
  if (dogOrCat) {
    add({ id: 'fleas', area: 'parasites', priority: 2, title: 'Monthly flea and tick prevention',
      why: `Because ${who}, flea and tick protection all year is the usual advice${pet.species === 'cat' ? ', with a product made for cats' : ''}.`,
      source: noteQuote('Fleas and ticks', 'all year'),
      reminder: { title: `Flea and tick treatment for ${n}`, type: 'medication', repeat: 'monthly', dueAt: at(now, 1) } });
    add({ id: 'worms', area: 'parasites', priority: 3, title: young ? 'Deworming while young' : 'Deworming every 3 months',
      why: young ? `Because ${who}, deworming is usually monthly until 6 months old. Ask your vet for the right product and dose.`
        : `Because ${who}, deworming is typically every 3 months, or as your vet advises from stool tests.`,
      source: noteQuote('Worms and deworming', young ? 'every 2 weeks early on' : 'Adults are typically dewormed'),
      // ponytail: reminders repeat daily/weekly/monthly only, so the adult 3-monthly dose is a one-off; add a quarterly repeat if owners ask
      reminder: young ? { title: `Deworming for ${n}`, type: 'medication', repeat: 'monthly', dueAt: at(now, 1) }
        : { title: `Deworming for ${n} (every 3 months)`, type: 'medication', repeat: 'none', dueAt: at(now, 7) } });
  }

  // ---- dental
  if (dogOrCat) {
    const breedTeeth = breed?.predispositions.find(p => /dental|periodont|gingiv|teeth/i.test(p));
    add({ id: 'teeth', area: 'dental', priority: pet.needs?.includes('teeth') || breedTeeth ? 1 : 4, title: 'Daily tooth brushing',
      why: breedTeeth ? `Because ${n} is a ${breed!.name}, a breed where ${breedTeeth.toLowerCase()} is seen more often. Daily brushing is the best home care.`
        : pet.needs?.includes('teeth') ? `You said ${n}'s teeth need care. Daily brushing is the best home care.`
          : `Because ${who}, daily brushing with a pet toothpaste is the most effective home dental care.`,
      source: breedTeeth ? { kind: 'breed', label: `Breed notes: ${breed!.name}`, quote: `Seen more often in this breed: ${breed!.predispositions.join(', ')}.` } : noteQuote('Dental care', 'Daily tooth brushing'),
      reminder: { title: `Brush ${n}'s teeth`, type: 'grooming', repeat: 'daily', dueAt: at(now, 0, 20) } });
  }

  // ---- grooming by coat, and nails
  if (breed) {
    const c = COAT[breed.coat];
    add({ id: 'coat', area: 'grooming', priority: 4, title: `Coat care: ${c.how}`,
      why: `Because ${n} is a ${breed.name}, with a ${breed.coat} coat.`,
      source: noteQuote('Brushing and shedding', c.phrase),
      reminder: { title: `Brush ${n}'s coat`, type: 'grooming', repeat: c.repeat, dueAt: at(now, 1, 18) } });
  }
  if (dogOrCat) add({ id: 'nails', area: 'grooming', priority: 5, title: 'Nail trim every few weeks',
    why: pet.species === 'cat' ? `Because ${who}; cats need only the sharp tips taken off.` : `Because ${who}; long nails click on hard floors and can split.`,
    source: noteQuote('Nail trimming', 'every 3-6 weeks'),
    reminder: { title: `Trim ${n}'s nails`, type: 'grooming', repeat: 'monthly', dueAt: at(now, 7, 18) } });

  // ---- exercise: the breed's own notes for a known breed, the general note otherwise
  if (pet.species === 'dog' && breed) add({ id: 'exercise', area: 'exercise', priority: 4, title: `Exercise that suits a ${breed.name}`,
    why: `Because ${n} is a ${breed.name}. ${breed.living}`,
    source: { kind: 'breed', label: `Breed notes: ${breed.name}`, quote: breed.living },
    reminder: { title: `Walk and play with ${n}`, type: 'other', repeat: 'daily', dueAt: at(now, 0, 18) } });
  else if (pet.species === 'cat') add({ id: 'exercise', area: 'exercise', priority: 5, title: 'Short play sessions every day',
    why: `Because ${who}, two or three short play sessions a day keep ${n} active, especially indoors.`,
    source: noteQuote('Exercise needs', 'Indoor cats benefit'),
    reminder: { title: `Play session with ${n}`, type: 'other', repeat: 'daily', dueAt: at(now, 0, 19) } });

  // ---- check-ups: twice a year for seniors, yearly for adults with no visit in a year
  const lastVisit = [...f.vetVisits].sort((a, b) => b.date.localeCompare(a.date))[0];
  const sinceVisit = lastVisit ? (now.getTime() - new Date(`${lastVisit.date}T00:00:00`).getTime()) / DAY : Infinity;
  if (stage === 'senior' && sinceVisit > 150) add({ id: 'senior-checkup', area: 'checkups', priority: 1, title: 'A check-up every six months',
    why: `Because ${who}, and ${pet.species === 'cat' ? 'cats count as senior from about 10' : 'dogs count as senior from about 7'}. ${lastVisit ? `The last vet visit logged was on ${longDate(lastVisit.date)}.` : 'No vet visit is logged yet.'}`,
    source: noteQuote('Senior pet care', 'Twice-yearly check-ups'),
    reminder: { title: `Book ${n}'s senior check-up`, type: 'vet', repeat: 'none', dueAt: at(now, 14) } });
  else if (dogOrCat && stage === 'adult' && sinceVisit > 365) add({ id: 'yearly-checkup', area: 'checkups', priority: 5, title: 'A yearly check-up',
    why: `${lastVisit ? `${n}'s last vet visit logged was on ${longDate(lastVisit.date)}.` : `No vet visit is logged for ${n}.`} Healthy adults usually see a vet once a year.`,
    source: noteQuote('Choosing and visiting a vet', 'at least once a year'),
    reminder: { title: `Book ${n}'s yearly check-up`, type: 'vet', repeat: 'none', dueAt: at(now, 14) } });

  // ---- weight: a monthly weigh-in when none is recent
  const lastW = [...f.weights].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const sinceW = lastW ? (now.getTime() - new Date(`${lastW.date}T00:00:00`).getTime()) / DAY : Infinity;
  if (sinceW > 30) add({ id: 'weigh', area: 'weight', priority: 2, title: 'A monthly weigh-in',
    why: lastW ? `${n}'s last weight (${fmtKg(lastW.kg)}) was logged ${Math.floor(sinceW)} days ago. A monthly weigh-in shows changes early.` : `No weight is logged for ${n} yet. Weights let PetGuide spot fast changes and plan portions.`,
    source: noteQuote('Overweight pets and weight loss', 'Weigh your pet'),
    reminder: { title: `Weigh ${n}`, type: 'other', repeat: 'monthly', dueAt: at(now, 1) } });

  // ---- setup suggestions from the onboarding answers (lib/personalize.ts), minus what the plan covers above
  const COVERED = new Set(['young-vax', 'vax', 'senior', 'teeth', 'weigh', 'reweigh']);
  for (const t of careTips(pet, { hasWeight: !!lastW, daysSinceWeight: lastW ? Math.floor(sinceW) : undefined, hasVet: f.hasVet, vaccinations: f.vaccinations.length, medications: f.medications }, now, 20)) {
    if (COVERED.has(t.id)) continue;
    add({ id: `tip:${t.id}`, area: 'setup', priority: t.id === 'meds' ? 0 : 6, title: t.title, why: t.body, view: t.view, action: t.action,
      source: t.id === 'breed' && breed ? { kind: 'breed', label: `Breed notes: ${breed.name}`, quote: `Seen more often in this breed: ${breed.predispositions.join(', ')}.` }
        : { kind: 'profile', label: 'What you told PetGuide when adding ' + n } });
  }

  // ---- what the owner has done changes what is shown
  const decided = new Map(prefs.map(p => [p.itemId, p]));
  const open = f.reminders.filter(r => !r.done);
  const done = f.reminders.filter(r => r.done);
  return items.map((i): PlanItem => {
    const pref = decided.get(i.id);
    const areaOpen = open.filter(r => areaOf(r) === i.area);
    const areaDone = done.filter(r => areaOf(r) === i.area).length;
    const late = areaOpen.filter(r => now.getTime() - new Date(r.dueAt).getTime() > 2 * DAY);
    let { priority } = i;
    let learned: string | undefined;
    if (late.length) { priority -= 2; learned = `Moved up: "${late[0].title}" is ${Math.floor((now.getTime() - new Date(late[0].dueAt).getTime()) / DAY)} days overdue.`; }
    else if (areaDone >= 3) { priority += 3; learned = `Moved down: you've ticked off ${areaDone} ${i.area} reminders, so this looks under control.`; }
    const ownReminder = pref?.reminderId ? f.reminders.find(r => r.id === pref.reminderId) : undefined;
    const status: PlanItem['status'] = pref?.decision === 'dismissed' ? 'dismissed'
      : pref?.decision === 'accepted' && (ownReminder || !pref.reminderId) ? 'accepted'
        : i.reminder && i.area !== 'setup' && i.area !== 'vaccines' && areaOpen.length ? 'covered' : 'suggested';
    return { ...i, priority, learned, status };
  }).sort((a, b) => a.priority - b.priority);
}

export interface Known { label: string; value: string }

/** Plain-language summary of what the plan was built from, for "What PetGuide knows about <pet>". */
export function whatWeKnow(pet: PetRec, f: PlanFacts, plan: PlanItem[], now = new Date()): Known[] {
  const breed = BREEDS.find(b => b.name === pet.breed);
  const ws = [...f.weights].sort((a, b) => a.date.localeCompare(b.date));
  const done = f.reminders.filter(r => r.done);
  const byArea = new Map<string, number>();
  for (const r of done) { const a = areaOf(r) ?? 'other'; byArea.set(a, (byArea.get(a) ?? 0) + 1); }
  const list = (s: PlanItem['status']) => plan.filter(i => i.status === s).map(i => i.title);
  return [
    { label: 'About', value: describe(pet, now) + (breed ? `, ${breed.coat} coat` : '') },
    { label: 'Care needs you picked', value: pet.needs?.length ? pet.needs.map(needLabel).join(', ') : 'None' },
    { label: 'Weight', value: ws.length ? `${ws.length} weigh-in${ws.length === 1 ? '' : 's'}, latest ${fmtKg(ws.at(-1)!.kg)} on ${longDate(ws.at(-1)!.date)}` : 'Not logged yet' },
    { label: 'Records', value: `${f.vaccinations.length} vaccination${f.vaccinations.length === 1 ? '' : 's'}, ${f.vetVisits.length} vet visit${f.vetVisits.length === 1 ? '' : 's'}, ${f.medications} medicine${f.medications === 1 ? '' : 's'}` },
    { label: 'Reminders you completed', value: done.length ? [...byArea].map(([a, k]) => `${k} ${a}`).join(', ') : 'None yet' },
    { label: 'You added to reminders', value: list('accepted').join('; ') || 'Nothing yet' },
    { label: 'You said "not for us" to', value: list('dismissed').join('; ') || 'Nothing' },
  ];
}
