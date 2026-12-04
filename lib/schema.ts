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
  dueAt: string; repeat: 'none' | 'daily' | 'weekly' | 'monthly'; done: boolean;
}
export interface SymptomCheckRec extends Base { petId: string; input: string; category: string; confidence: number; urgency: Urgency; issues: string[] }
export interface ScanRec extends Base { petId: string; label: string; confidence: number; urgency?: Urgency; image?: string }
export interface FeedbackRec extends Base {
  task: 'breed' | 'skin' | 'symptom'; label: string; predicted: string; confidence: number; correct: boolean; image?: string; text?: string;
}
export interface VetRec extends Base { name: string; address?: string; phone?: string; petId?: string }
export interface PlanRec extends Base { petId: string; kcalPerDay: number; summary: string; input: Record<string, unknown> }
export interface ActivityRec extends Base { petId?: string; kind: string; summary: string }
export interface SettingRec { key: string; value: unknown }
export interface AuditRec { seq?: number; at: string; table: string; recordId: string; op: 'create' | 'update' | 'delete' | 'import' | 'migrate'; summary?: string }

export interface Tables {
  pets: PetRec; weights: WeightRec; meals: MealRec; medications: MedicationRec; vaccinations: VaccinationRec;
  vetVisits: VetVisitRec; reminders: ReminderRec; symptomChecks: SymptomCheckRec; skinScans: ScanRec; breedScans: ScanRec;
  feedback: FeedbackRec; vets: VetRec; plans: PlanRec; activity: ActivityRec;
}
export type TableName = keyof Tables;
export const TABLES: TableName[] = ['pets', 'weights', 'meals', 'medications', 'vaccinations', 'vetVisits', 'reminders',
  'symptomChecks', 'skinScans', 'breedScans', 'feedback', 'vets', 'plans', 'activity'];
/** Tables whose rows belong to a pet (deleted with it). */
export const PET_CHILDREN: TableName[] = ['weights', 'meals', 'medications', 'vaccinations', 'vetVisits', 'reminders',
  'symptomChecks', 'skinScans', 'breedScans', 'plans', 'activity'];

export class ValidationError extends Error {
  problems: string[];
  constructor(problems: string[]) { super(problems.join('; ')); this.name = 'ValidationError'; this.problems = problems; }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isDate = (v: unknown): v is string => typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));
const isIso = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const nonEmpty = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const dayOf = (d: Date) => d.toISOString().slice(0, 10);

/** Returns a list of problems (empty = valid). `now` is injectable for tests. */
export function problems<T extends TableName>(table: T, r: Partial<Tables[T]>, now = new Date()): string[] {
  const p: string[] = [];
  const req = (ok: boolean, msg: string) => { if (!ok) p.push(msg); };
  const notFuture = (v: unknown, what: string) => req(!isDate(v) || v <= dayOf(now), `${what} can't be in the future`);
  const rec = r as Record<string, unknown>;
  req(nonEmpty(rec.id, 64), 'id is required');
  req(isIso(rec.createdAt) && isIso(rec.updatedAt), 'createdAt and updatedAt are required');
  if (PET_CHILDREN.includes(table) && table !== 'activity') req(nonEmpty(rec.petId, 64), 'petId is required');

  switch (table) {
    case 'pets': {
      const x = r as Partial<PetRec>;
      req(nonEmpty(x.name, 40), 'Name is required (up to 40 characters)');
      req(x.species === 'dog' || x.species === 'cat' || x.species === 'other', 'Species must be dog, cat or other');
      req(nonEmpty(x.breed, 80), 'Breed is required');
      req(x.birthDate === undefined || isDate(x.birthDate), 'Birth date must be a valid date');
      notFuture(x.birthDate, 'Birth date');
      req(Array.isArray(x.allergies) && Array.isArray(x.conditions), 'allergies and conditions must be lists');
      req(x.sex === undefined || ['male', 'female', 'unknown'].includes(x.sex), 'Sex must be male, female or unknown');
      req(x.microchip === undefined || /^[0-9A-Za-z-]{0,23}$/.test(x.microchip), 'Microchip must be up to 23 letters or digits');
      req(x.photo === undefined || (typeof x.photo === 'string' && x.photo.startsWith('data:image/') && x.photo.length < 400_000), 'Photo must be a small image');
      break;
    }
    case 'weights': {
      const x = r as Partial<WeightRec>;
      req(typeof x.kg === 'number' && Number.isFinite(x.kg) && x.kg > 0 && x.kg < 200, 'Weight must be more than 0 and under 200 kg');
      req(isDate(x.date), 'Date is required'); notFuture(x.date, 'Weight date');
      break;
    }
    case 'meals': {
      const x = r as Partial<MealRec>;
      req(isDate(x.date), 'Date is required'); notFuture(x.date, 'Meal date');
      req(nonEmpty(x.food, 120), 'Food is required');
      req(x.grams === undefined || (x.grams > 0 && x.grams < 5000), 'Grams must be positive');
      req(x.kcal === undefined || (x.kcal > 0 && x.kcal < 20000), 'Calories must be positive');
      break;
    }
    case 'medications': {
      const x = r as Partial<MedicationRec>;
      req(nonEmpty(x.name, 80), 'Medication name is required');
      req(nonEmpty(x.dose, 80), 'Dose is required');
      req(Array.isArray(x.times) && x.times.length > 0 && x.times.every(t => TIME.test(t)), 'Add at least one dose time (HH:MM)');
      req(Number.isInteger(x.everyNDays) && (x.everyNDays as number) >= 1 && (x.everyNDays as number) <= 365, 'Repeat every 1 to 365 days');
      req(isDate(x.start), 'Start date is required');
      req(x.end === undefined || (isDate(x.end) && isDate(x.start) && x.end >= x.start), 'End date must be on or after the start date');
      req(x.lastGivenAt === undefined || isIso(x.lastGivenAt), 'Last given must be a time');
      break;
    }
    case 'vaccinations': {
      const x = r as Partial<VaccinationRec>;
      req(nonEmpty(x.name, 80), 'Vaccine name is required');
      req(isDate(x.date), 'Date given is required'); notFuture(x.date, 'Date given');
      req(x.nextDue === undefined || (isDate(x.nextDue) && isDate(x.date) && x.nextDue > x.date), 'Next due must be after the date given');
      break;
    }
    case 'vetVisits': {
      const x = r as Partial<VetVisitRec>;
      req(isDate(x.date), 'Date is required'); notFuture(x.date, 'Visit date');
      req(nonEmpty(x.clinic, 120), 'Clinic is required');
      req(nonEmpty(x.reason, 200), 'Reason is required');
      break;
    }
    case 'reminders': {
      const x = r as Partial<ReminderRec>;
      req(nonEmpty(x.title, 120), 'Title is required');
      req(['medication', 'vaccination', 'grooming', 'vet', 'other'].includes(x.type as string), 'Pick a reminder type');
      req(isIso(x.dueAt), 'Due time is required');
      req(['none', 'daily', 'weekly', 'monthly'].includes(x.repeat as string), 'Pick how often it repeats');
      req(typeof x.done === 'boolean', 'done must be true or false');
      break;
    }
    case 'symptomChecks': {
      const x = r as Partial<SymptomCheckRec>;
      req(nonEmpty(x.input, 2000), 'Description is required');
      req(nonEmpty(x.category), 'Category is required');
      req(typeof x.confidence === 'number' && x.confidence >= 0 && x.confidence <= 1, 'Confidence must be 0-1');
      req(['Home Care', 'Vet Visit Soon', 'Emergency'].includes(x.urgency as string), 'Urgency is invalid');
      break;
    }
    case 'skinScans': case 'breedScans': {
      const x = r as Partial<ScanRec>;
      req(nonEmpty(x.label), 'Label is required');
      req(typeof x.confidence === 'number' && x.confidence >= 0 && x.confidence <= 1, 'Confidence must be 0-1');
      break;
    }
    case 'feedback': {
      const x = r as Partial<FeedbackRec>;
      req(['breed', 'skin', 'symptom'].includes(x.task as string), 'Task is invalid');
      req(nonEmpty(x.label) && nonEmpty(x.predicted), 'Label and prediction are required');
      req(typeof x.confidence === 'number' && x.confidence >= 0 && x.confidence <= 1, 'Confidence must be 0-1');
      req(typeof x.correct === 'boolean', 'correct must be true or false');
      break;
    }
    case 'vets': {
      const x = r as Partial<VetRec>;
      req(nonEmpty(x.name, 120), 'Clinic name is required');
      req(x.phone === undefined || /^[0-9+()\-\s.]{3,30}$/.test(x.phone), 'Phone can only contain digits, spaces and + ( ) - .');
      break;
    }
    case 'plans': {
      const x = r as Partial<PlanRec>;
      req(typeof x.kcalPerDay === 'number' && x.kcalPerDay > 0, 'Calories must be positive');
      req(nonEmpty(x.summary, 500), 'Summary is required');
      break;
    }
    case 'activity': {
      const x = r as Partial<ActivityRec>;
      req(nonEmpty(x.kind, 60) && nonEmpty(x.summary, 300), 'Kind and summary are required');
      break;
    }
  }
  return p;
}

export function validate<T extends TableName>(table: T, r: Partial<Tables[T]>, now = new Date()): Tables[T] {
  const p = problems(table, r, now);
  if (p.length) throw new ValidationError(p);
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

/** Life stage used by the nutrition calculator. */
export function lifeStageOf(species: Species, birthDate: string | undefined, now = new Date()): 'young' | 'growing' | 'adult' | 'senior' | undefined {
  const a = ageOf(birthDate, now);
  if (!a) return undefined;
  const totalMonths = a.years * 12 + a.months;
  if (totalMonths < 4) return 'young';
  if (totalMonths < 12) return 'growing';
  return a.years >= (species === 'cat' ? 10 : 7) ? 'senior' : 'adult';
}
