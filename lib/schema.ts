// Record types and validators for the local database. Pure functions: every write goes through validate().
// ponytail: hand-written validators instead of a schema library; the rules are simple and this keeps the bundle small.

export type Species = 'dog' | 'cat' | 'other';
export type Urgency = 'Home Care' | 'Vet Visit Soon' | 'Emergency';

interface Base { id: string; createdAt: string; updatedAt: string }

export interface PetRec extends Base {
  name: string;
  species: Species;
  breed: string;
  lifespan?: string; // typical breed lifespan, e.g. "12-15 years"
  birthDate?: string; // YYYY-MM-DD
  sex?: 'male' | 'female' | 'unknown';
  neutered?: boolean;
  photo?: string; // downscaled JPEG data URL
  allergies: string[];
  conditions: string[];
  microchip?: string;
  notes?: string;
  activity?: 'low' | 'normal' | 'high'; // from onboarding; prefills the nutrition planner
  needs?: string[]; // care needs picked in onboarding (ids from lib/onboarding.ts NEEDS)
}
export interface WeightRec extends Base { petId: string; date: string; kg: number }
export interface MealRec extends Base { petId: string; date: string; food: string; grams?: number; kcal?: number }
export interface MedicationRec extends Base {
  petId: string; name: string; dose: string;
  times: string[]; // "HH:MM" dose times on a dosing day
  everyNDays: number; // 1 = daily
  start: string; end?: string; // YYYY-MM-DD
  lastGivenAt?: string; // ISO
}
export interface VaccinationRec extends Base { petId: string; name: string; date: string; nextDue?: string }
export interface VetVisitRec extends Base { petId: string; date: string; clinic: string; reason: string; notes?: string }
export interface ReminderRec extends Base {
  petId: string; title: string; type: 'medication' | 'vaccination' | 'grooming' | 'vet' | 'other';
  dueAt: string; repeat: 'none' | 'daily' | 'weekly' | 'monthly' | 'quarterly'; done: boolean;
}
export interface SymptomCheckRec extends Base { petId: string; input: string; category: string; confidence: number; urgency: Urgency; issues: string[] }
export interface ScanRec extends Base { petId: string; label: string; confidence: number; urgency?: Urgency; image?: string }
export interface FeedbackRec extends Base {
  task: 'breed' | 'skin' | 'symptom'; label: string; predicted: string; confidence: number; correct: boolean; image?: string; text?: string;
}
export interface VetRec extends Base { name: string; address?: string; phone?: string; petId?: string }
export interface PlanRec extends Base { petId: string; kcalPerDay: number; summary: string; input: Record<string, unknown> }
export interface ActivityRec extends Base { petId?: string; kind: string; summary: string }
/** The owner's answer to a care-plan item (lib/carePlan.ts): accepted (with the reminder it created) or dismissed. */
export interface CarePrefRec extends Base { petId: string; itemId: string; decision: 'accepted' | 'dismissed'; reminderId?: string }
export interface SettingRec { key: string; value: unknown }
export interface AuditRec { seq?: number; at: string; table: string; recordId: string; op: 'create' | 'update' | 'delete' | 'import' | 'migrate'; summary?: string }

export interface Tables {
  pets: PetRec; weights: WeightRec; meals: MealRec; medications: MedicationRec; vaccinations: VaccinationRec;
  vetVisits: VetVisitRec; reminders: ReminderRec; symptomChecks: SymptomCheckRec; skinScans: ScanRec; breedScans: ScanRec;
  feedback: FeedbackRec; vets: VetRec; plans: PlanRec; activity: ActivityRec; carePrefs: CarePrefRec;
}
export type TableName = keyof Tables;
export const TABLES: TableName[] = ['pets', 'weights', 'meals', 'medications', 'vaccinations', 'vetVisits', 'reminders',
  'symptomChecks', 'skinScans', 'breedScans', 'feedback', 'vets', 'plans', 'activity', 'carePrefs'];
/** Tables whose rows belong to a pet (deleted with it). */
export const PET_CHILDREN: TableName[] = ['weights', 'meals', 'medications', 'vaccinations', 'vetVisits', 'reminders',
  'symptomChecks', 'skinScans', 'breedScans', 'plans', 'activity', 'carePrefs'];

// Every field each table may hold, and its kind. Anything else (an unknown key, a wrong type, an over-long string, a
// photo that isn't a small JPEG, PNG or WebP) is refused before the per-table rules below run. Backups go through this.
// 'long' is free text that no version before V2.5 limited (notes, an address, a symptom description kept as feedback):
// real data from those versions holds pasted vet summaries well over 2,000 characters, so it gets a higher cap.
type Kind = 's' | 'long' | 'n' | 'b' | 'list' | 'img' | 'obj';
const B: Record<string, Kind> = { id: 's', createdAt: 's', updatedAt: 's' };
const SCAN: Record<string, Kind> = { ...B, petId: 's', label: 's', confidence: 'n', urgency: 's', image: 'img' };
export const FIELDS: Record<TableName, Record<string, Kind>> = {
  pets: { ...B, name: 's', species: 's', breed: 's', lifespan: 's', birthDate: 's', sex: 's', neutered: 'b', photo: 'img', allergies: 'list', conditions: 'list', microchip: 's', notes: 'long', activity: 's', needs: 'list' },
  weights: { ...B, petId: 's', date: 's', kg: 'n' },
  meals: { ...B, petId: 's', date: 's', food: 's', grams: 'n', kcal: 'n' },
  medications: { ...B, petId: 's', name: 's', dose: 's', times: 'list', everyNDays: 'n', start: 's', end: 's', lastGivenAt: 's' },
  vaccinations: { ...B, petId: 's', name: 's', date: 's', nextDue: 's' },
  vetVisits: { ...B, petId: 's', date: 's', clinic: 's', reason: 's', notes: 'long' },
  reminders: { ...B, petId: 's', title: 's', type: 's', dueAt: 's', repeat: 's', done: 'b' },
  symptomChecks: { ...B, petId: 's', input: 's', category: 's', confidence: 'n', urgency: 's', issues: 'list' },
  skinScans: SCAN, breedScans: SCAN,
  feedback: { ...B, task: 's', label: 's', predicted: 's', confidence: 'n', correct: 'b', image: 'img', text: 'long' },
  vets: { ...B, name: 's', address: 'long', phone: 's', petId: 's' },
  plans: { ...B, petId: 's', kcalPerDay: 'n', summary: 's', input: 'obj' },
  activity: { ...B, petId: 's', kind: 's', summary: 's' },
  carePrefs: { ...B, petId: 's', itemId: 's', decision: 's', reminderId: 's' },
};
export const MAX_TEXT = 2000; // longest short text (a symptom description)
export const MAX_LONG_TEXT = 20_000; // longest 'long' text (about 8 pages)
export const MAX_IMAGE = 400_000; // characters in a stored photo (a downscaled JPEG data URL)
const IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const isSmallValue = (x: unknown) => x === undefined || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)) || (typeof x === 'string' && x.length <= 200);
const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

/** The first problem with a record's shape (keys and types), or undefined when every field is known and well formed. */
export function shapeProblem(table: TableName, r: unknown): string | undefined {
  if (!isPlain(r)) return 'not a record';
  const kinds = FIELDS[table];
  for (const [k, v] of Object.entries(r)) {
    if (v === undefined) continue;
    const kind = Object.hasOwn(kinds, k) ? kinds[k] : undefined;
    const bad = (why: string) => `${k}: ${why}`;
    if (!kind) return `unknown field "${k.slice(0, 40)}"`;
    if (kind === 's' && !(typeof v === 'string' && v.length <= MAX_TEXT)) return bad(`must be text up to ${MAX_TEXT} characters`);
    if (kind === 'long' && !(typeof v === 'string' && v.length <= MAX_LONG_TEXT)) return bad(`must be text up to ${MAX_LONG_TEXT} characters`);
    if (kind === 'n' && !(typeof v === 'number' && Number.isFinite(v))) return bad('must be a number');
    if (kind === 'b' && typeof v !== 'boolean') return bad('must be true or false');
    if (kind === 'img' && !(typeof v === 'string' && v.length < MAX_IMAGE && IMAGE.test(v))) return bad('must be a small JPEG, PNG or WebP image');
    if (kind === 'list' && !(Array.isArray(v) && v.length <= 50 && v.every(x => typeof x === 'string' && x.length <= MAX_TEXT))) return bad(`must be a list of up to 50 texts of up to ${MAX_TEXT} characters`);
    if (kind === 'obj' && !(isPlain(v) && Object.keys(v).length <= 40 && Object.entries(v).every(([kk, x]) => kk.length <= 40 && isSmallValue(x)))) return bad('must be a small set of plain values');
  }
  return undefined;
}

/** A stored record with only the fields this version knows, and the names of the ones left out. Older versions never
 *  wrote other fields (checked against every release, see docs/security.md), but a record changed by hand could have
 *  them; the app never reads them, so an edit or a backup leaves them out instead of failing. Nulls count as absent. */
export function knownFields<R extends object>(table: TableName, r: R): { rec: R; dropped: string[] } {
  const rec = {} as Record<string, unknown>, dropped: string[] = [];
  for (const [k, v] of Object.entries(r)) {
    if (v === null || v === undefined) continue;
    if (Object.hasOwn(FIELDS[table], k)) rec[k] = v; else dropped.push(k);
  }
  return { rec: rec as R, dropped };
}

export class ValidationError extends Error {
  problems: string[];
  fields: Record<string, string>;
  constructor(problems: string[], fields: Record<string, string> = {}) {
    super(problems.join('; ')); this.name = 'ValidationError'; this.problems = problems; this.fields = fields;
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isDate = (v: unknown): v is string => typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));
const isIso = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const nonEmpty = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const dayOf = (d: Date) => d.toISOString().slice(0, 10);

/** Returns a list of problems (empty = valid). `now` is injectable for tests. */
export function problems<T extends TableName>(table: T, r: Partial<Tables[T]>, now = new Date()): string[] {
  return Object.values(fieldProblems(table, r, now));
}

/** Problems keyed by field name (first problem per field), for inline form errors. */
export function fieldProblems<T extends TableName>(table: T, r: Partial<Tables[T]>, now = new Date()): Record<string, string> {
  const p: Record<string, string> = {};
  const req = (ok: boolean, msg: string, field: string) => { if (!ok && !p[field]) p[field] = msg; };
  const notFuture = (v: unknown, what: string, field: string) => req(!isDate(v) || v <= dayOf(now), `${what} can't be in the future`, field);
  const rec = r as Record<string, unknown>;
  req(nonEmpty(rec.id, 64), 'id is required', 'id');
  req(isIso(rec.createdAt) && isIso(rec.updatedAt), 'createdAt and updatedAt are required', 'createdAt');
  if (PET_CHILDREN.includes(table) && table !== 'activity') req(nonEmpty(rec.petId, 64), 'petId is required', 'petId');

  switch (table) {
    case 'pets': {
      const x = r as Partial<PetRec>;
      req(nonEmpty(x.name, 40), 'Name is required (up to 40 characters)', 'name');
      req(x.species === 'dog' || x.species === 'cat' || x.species === 'other', 'Species must be dog, cat or other', 'species');
      req(nonEmpty(x.breed, 80), 'Breed is required', 'breed');
      req(x.birthDate === undefined || isDate(x.birthDate), 'Birth date must be a valid date', 'birthDate');
      notFuture(x.birthDate, 'Birth date', 'birthDate');
      req(Array.isArray(x.allergies) && Array.isArray(x.conditions), 'allergies and conditions must be lists', 'allergies');
      req(x.sex === undefined || ['male', 'female', 'unknown'].includes(x.sex), 'Sex must be male, female or unknown', 'sex');
      req(x.microchip === undefined || /^[0-9A-Za-z-]{0,23}$/.test(x.microchip), 'Microchip must be up to 23 letters or digits', 'microchip');
      req(x.activity === undefined || ['low', 'normal', 'high'].includes(x.activity), 'Activity must be low, normal or high', 'activity');
      req(x.needs === undefined || (Array.isArray(x.needs) && x.needs.length <= 12 && x.needs.every(n => nonEmpty(n, 40))), 'Care needs must be a short list', 'needs');
      req(x.photo === undefined || (typeof x.photo === 'string' && x.photo.startsWith('data:image/') && x.photo.length < 400_000), 'Photo must be a small image', 'photo');
      break;
    }
    case 'weights': {
      const x = r as Partial<WeightRec>;
      req(typeof x.kg === 'number' && Number.isFinite(x.kg) && x.kg > 0 && x.kg < 200, 'Weight must be more than 0 and under 200 kg', 'kg');
      req(isDate(x.date), 'Date is required', 'date'); notFuture(x.date, 'Weight date', 'date');
      break;
    }
    case 'meals': {
      const x = r as Partial<MealRec>;
      req(isDate(x.date), 'Date is required', 'date'); notFuture(x.date, 'Meal date', 'date');
      req(nonEmpty(x.food, 120), 'Food is required', 'food');
      req(x.grams === undefined || (x.grams > 0 && x.grams < 5000), 'Grams must be positive', 'grams');
      req(x.kcal === undefined || (x.kcal > 0 && x.kcal < 20000), 'Calories must be positive', 'kcal');
      break;
    }
    case 'medications': {
      const x = r as Partial<MedicationRec>;
      req(nonEmpty(x.name, 80), 'Medication name is required', 'name');
      req(nonEmpty(x.dose, 80), 'Dose is required', 'dose');
      req(Array.isArray(x.times) && x.times.length > 0 && x.times.every(t => TIME.test(t)), 'Add at least one dose time (HH:MM)', 'times');
      req(Number.isInteger(x.everyNDays) && (x.everyNDays as number) >= 1 && (x.everyNDays as number) <= 365, 'Repeat every 1 to 365 days', 'everyNDays');
      req(isDate(x.start), 'Start date is required', 'start');
      req(x.end === undefined || (isDate(x.end) && isDate(x.start) && x.end >= x.start), 'End date must be on or after the start date', 'end');
      req(x.lastGivenAt === undefined || isIso(x.lastGivenAt), 'Last given must be a time', 'lastGivenAt');
      break;
    }
    case 'vaccinations': {
      const x = r as Partial<VaccinationRec>;
      req(nonEmpty(x.name, 80), 'Vaccine name is required', 'name');
      req(isDate(x.date), 'Date given is required', 'date'); notFuture(x.date, 'Date given', 'date');
      req(x.nextDue === undefined || (isDate(x.nextDue) && isDate(x.date) && x.nextDue > x.date), 'Next due must be after the date given', 'nextDue');
      break;
    }
    case 'vetVisits': {
      const x = r as Partial<VetVisitRec>;
      req(isDate(x.date), 'Date is required', 'date'); notFuture(x.date, 'Visit date', 'date');
      req(nonEmpty(x.clinic, 120), 'Clinic is required', 'clinic');
      req(nonEmpty(x.reason, 200), 'Reason is required', 'reason');
      break;
    }
    case 'reminders': {
      const x = r as Partial<ReminderRec>;
      req(nonEmpty(x.title, 120), 'Title is required', 'title');
      req(['medication', 'vaccination', 'grooming', 'vet', 'other'].includes(x.type as string), 'Pick a reminder type', 'type');
      req(isIso(x.dueAt), 'Due time is required', 'dueAt');
      req(['none', 'daily', 'weekly', 'monthly', 'quarterly'].includes(x.repeat as string), 'Pick how often it repeats', 'repeat');
      req(typeof x.done === 'boolean', 'done must be true or false', 'done');
      break;
    }
    case 'symptomChecks': {
      const x = r as Partial<SymptomCheckRec>;
      req(nonEmpty(x.input, 2000), 'Description is required', 'input');
      req(nonEmpty(x.category), 'Category is required', 'category');
      req(typeof x.confidence === 'number' && x.confidence >= 0 && x.confidence <= 1, 'Confidence must be 0-1', 'confidence');
      req(['Home Care', 'Vet Visit Soon', 'Emergency'].includes(x.urgency as string), 'Urgency is invalid', 'urgency');
      break;
    }
    case 'skinScans': case 'breedScans': {
      const x = r as Partial<ScanRec>;
      req(nonEmpty(x.label), 'Label is required', 'label');
      req(typeof x.confidence === 'number' && x.confidence >= 0 && x.confidence <= 1, 'Confidence must be 0-1', 'confidence');
      break;
    }
    case 'feedback': {
      const x = r as Partial<FeedbackRec>;
      req(['breed', 'skin', 'symptom'].includes(x.task as string), 'Task is invalid', 'task');
      req(nonEmpty(x.label) && nonEmpty(x.predicted), 'Label and prediction are required', 'label');
      req(typeof x.confidence === 'number' && x.confidence >= 0 && x.confidence <= 1, 'Confidence must be 0-1', 'confidence');
      req(typeof x.correct === 'boolean', 'correct must be true or false', 'correct');
      break;
    }
    case 'vets': {
      const x = r as Partial<VetRec>;
      req(nonEmpty(x.name, 120), 'Clinic name is required', 'name');
      req(x.phone === undefined || /^[0-9+()\-\s.]{3,30}$/.test(x.phone), 'Phone can only contain digits, spaces and + ( ) - .', 'phone');
      break;
    }
    case 'plans': {
      const x = r as Partial<PlanRec>;
      req(typeof x.kcalPerDay === 'number' && x.kcalPerDay > 0, 'Calories must be positive', 'kcalPerDay');
      req(nonEmpty(x.summary, 500), 'Summary is required', 'summary');
      break;
    }
    case 'carePrefs': {
      const x = r as Partial<CarePrefRec>;
      req(nonEmpty(x.itemId, 80), 'Care plan item is required', 'itemId');
      req(x.decision === 'accepted' || x.decision === 'dismissed', 'Decision must be accepted or dismissed', 'decision');
      req(x.reminderId === undefined || nonEmpty(x.reminderId, 64), 'Reminder id is invalid', 'reminderId');
      break;
    }
    case 'activity': {
      const x = r as Partial<ActivityRec>;
      req(nonEmpty(x.kind, 60) && nonEmpty(x.summary, 300), 'Kind and summary are required', 'summary');
      break;
    }
  }
  return p;
}

export function validate<T extends TableName>(table: T, r: Partial<Tables[T]>, now = new Date()): Tables[T] {
  const shape = shapeProblem(table, r);
  if (shape) throw new ValidationError([shape], { form: shape });
  const f = fieldProblems(table, r, now);
  if (Object.keys(f).length) throw new ValidationError(Object.values(f), f);
  return r as Tables[T];
}

/** Whole years and months between a birth date and `now`; undefined when unknown or in the future. */
export function ageOf(birthDate: string | undefined, now = new Date()): { years: number; months: number; text: string } | undefined {
  if (!birthDate || !isDate(birthDate)) return undefined;
  const [y, m, d] = birthDate.split('-').map(Number);
  let months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  if (now.getDate() < d) months -= 1;
  if (months < 0) return undefined;
  const years = Math.floor(months / 12), rest = months % 12;
  const text = years === 0 ? `${rest} month${rest === 1 ? '' : 's'}` : rest === 0 ? `${years} year${years === 1 ? '' : 's'}` : `${years} yr ${rest} mo`;
  return { years, months: rest, text };
}

/** One rule for showing a weight everywhere: one decimal, two under 1 kg (so 4.08 kg reads "4.1 kg"). A difference
 *  takes the precision of the weight it belongs to (`ref`), so 4.1 kg minus 3.6 kg reads "0.5 kg". */
export const kgDecimals = (kg: number) => (kg < 1 ? 2 : 1);
export const fmtKg = (kg: number, ref = kg) => `${kg.toFixed(kgDecimals(ref))} kg`;

/** Life stage used by the nutrition calculator. */
export function lifeStageOf(species: Species, birthDate: string | undefined, now = new Date()): 'young' | 'growing' | 'adult' | 'senior' | undefined {
  const a = ageOf(birthDate, now);
  if (!a) return undefined;
  const totalMonths = a.years * 12 + a.months;
  if (totalMonths < 4) return 'young';
  if (totalMonths < 12) return 'growing';
  return a.years >= (species === 'cat' ? 10 : 7) ? 'senior' : 'adult';
}
