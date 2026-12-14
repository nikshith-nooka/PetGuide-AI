// Local database (IndexedDB via Dexie). Every write is validated, timestamped and audited in the same transaction.
import Dexie, { type Table } from 'dexie';
import {
  TABLES, PET_CHILDREN, validate, ValidationError,
  type TableName, type Tables, type PetRec, type SettingRec, type AuditRec, type FeedbackRec, type VetRec, type ActivityRec,
} from './schema.ts';

export const SCHEMA_VERSION = 2;
/** Backups from these versions can be restored (version 2 only added the carePrefs table). */
const READABLE_VERSIONS = [1, 2];

class PetGuideDB extends Dexie {
  pets!: Table<PetRec, string>;
  settings!: Table<SettingRec, string>;
  audit!: Table<AuditRec, number>;
  constructor(name = 'petguide') {
    super(name);
    // Versioned schema. To change it, add the next `this.version(n).stores({...})` below; never edit an earlier one.
    this.version(1).stores({
      pets: 'id, name, species, updatedAt',
      weights: 'id, petId, date, [petId+date]',
      meals: 'id, petId, date',
      medications: 'id, petId, start',
      vaccinations: 'id, petId, nextDue',
      vetVisits: 'id, petId, date',
      reminders: 'id, petId, dueAt, done',
      symptomChecks: 'id, petId, createdAt',
      skinScans: 'id, petId, createdAt',
      breedScans: 'id, petId, createdAt',
      feedback: 'id, task, createdAt',
      vets: 'id, petId',
      plans: 'id, petId, createdAt',
      activity: 'id, petId, createdAt',
      settings: 'key',
      audit: '++seq, table, recordId, at',
    });
    // v2: care-plan answers (accepted / dismissed), deleted with their pet like every other pet record.
    this.version(2).stores({ carePrefs: 'id, petId, itemId' });
  }
  t<T extends TableName>(name: T) { return this.table(name) as Table<Tables[T], string>; }
}

export let db = new PetGuideDB();
/** Tests use a fresh database per run. */
export function useDatabase(name: string) { db = new PetGuideDB(name); return db; }

const nowIso = () => new Date().toISOString();
const newId = () => crypto.randomUUID();
const audit = (table: string, recordId: string, op: AuditRec['op'], summary?: string) =>
  db.audit.add({ at: nowIso(), table, recordId, op, summary });

export type Input<T extends TableName> = Omit<Tables[T], 'id' | 'createdAt' | 'updatedAt'>;

export async function create<T extends TableName>(table: T, data: Input<T>): Promise<Tables[T]> {
  const ts = nowIso();
  const rec = validate(table, { ...data, id: newId(), createdAt: ts, updatedAt: ts } as Partial<Tables[T]>);
  if ('petId' in rec && rec.petId && !(await db.pets.get(rec.petId as string))) throw new ValidationError(['That pet no longer exists']);
  await db.transaction('rw', db.t(table), db.audit, db.pets, async () => {
    await db.t(table).add(rec);
    await audit(table, rec.id, 'create');
  });
  return rec;
}

export async function update<T extends TableName>(table: T, id: string, patch: Partial<Input<T>>): Promise<Tables[T]> {
  return db.transaction('rw', db.t(table), db.audit, async () => {
    const cur = await db.t(table).get(id);
    if (!cur) throw new ValidationError(['That record no longer exists']);
    const rec = validate(table, { ...cur, ...patch, id, createdAt: cur.createdAt, updatedAt: nowIso() } as Partial<Tables[T]>);
    await db.t(table).put(rec);
    await audit(table, id, 'update', Object.keys(patch).join(','));
    return rec;
  });
}

/** A deleted record (plus, for a pet, all of its children) so the UI can offer undo. */
export type Snapshot = { table: TableName; rows: unknown[] }[];

export async function remove(table: TableName, id: string): Promise<Snapshot> {
  if (table === 'pets') return deletePet(id);
  return db.transaction('rw', db.t(table), db.audit, async () => {
    const cur = await db.t(table).get(id);
    if (!cur) return [];
    await db.t(table).delete(id);
    await audit(table, id, 'delete');
    return [{ table, rows: [cur] }];
  });
}

/** Deletes a pet and everything that belongs to it, atomically. */
export async function deletePet(id: string): Promise<Snapshot> {
  const tables = [db.pets, db.audit, db.settings, ...PET_CHILDREN.map(t => db.t(t)), db.t('vets')] as Table[];
  return db.transaction('rw', tables, async () => {
    const pet = await db.pets.get(id);
    if (!pet) return [];
    const snap: Snapshot = [{ table: 'pets', rows: [pet] }];
    for (const t of [...PET_CHILDREN, 'vets'] as TableName[]) {
      const rows = await db.t(t).where('petId').equals(id).toArray();
      if (rows.length) {
        snap.push({ table: t, rows });
        await db.t(t).bulkDelete(rows.map(r => r.id));
      }
    }
    await db.pets.delete(id);
    if ((await getSetting<string>('currentPetId')) === id) await db.settings.delete('currentPetId');
    await audit('pets', id, 'delete', `cascade ${snap.reduce((n, s) => n + s.rows.length, 0) - 1} child rows`);
    return snap;
  });
}

/** Undo: put back exactly what a delete removed. */
export async function restore(snap: Snapshot) {
  const tables: Table[] = [...new Set(snap.map(s => s.table))].map(t => db.t(t) as Table);
  await db.transaction('rw', [...tables, db.audit as Table], async () => {
    for (const s of snap) {
      await db.t(s.table).bulkPut(s.rows as never[]);
      for (const r of s.rows as { id: string }[]) await audit(s.table, r.id, 'create', 'undo');
    }
  });
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  return (await db.settings.get(key))?.value as T | undefined;
}
export const setSetting = (key: string, value: unknown) => db.settings.put({ key, value });

export const logActivity = (kind: string, summary: string, petId?: string) =>
  create('activity', { kind, summary: summary.slice(0, 300), ...(petId ? { petId } : {}) } as Input<'activity'>);

// ---------- migration from the old localStorage store ----------

const OLD_KEYS = { pet: 'petguide.pet', details: 'petguide.details', history: 'petguide.history', feedback: 'petguide.feedback', vets: 'petguide.vets' };

/** One-time copy of the pre-database localStorage data. Idempotent; deletes the old keys only after a successful commit. */
export async function migrateFromLocalStorage(storage: Pick<Storage, 'getItem' | 'removeItem'>): Promise<{ migrated: number }> {
  if (await getSetting('migratedFromLocalStorage')) return { migrated: 0 };
  const read = <T,>(k: string): T | undefined => { try { const v = storage.getItem(k); return v ? JSON.parse(v) as T : undefined; } catch { return undefined; } };
  const oldPet = read<{ name: string; age?: string; breed: string; species?: string }>(OLD_KEYS.pet);
  const history = read<{ ts: string; kind: string; summary: string }[]>(OLD_KEYS.history) ?? [];
  const feedback = read<(Omit<FeedbackRec, 'createdAt' | 'updatedAt'> & { ts: string })[]>(OLD_KEYS.feedback) ?? [];
  const vets = read<{ name: string; address?: string; phone?: string }[]>(OLD_KEYS.vets) ?? [];
  let n = 0, already = false;
  await db.transaction('rw', [db.pets, db.t('activity'), db.t('feedback'), db.t('vets'), db.settings, db.audit], async () => {
    // Checked again inside the transaction so two tabs (or React StrictMode's double effect) can't both migrate.
    if (await db.settings.get('migratedFromLocalStorage')) { already = true; return; }
    let petId: string | undefined;
    if (oldPet?.name && oldPet.breed) {
      const ts = nowIso();
      const species = (['dog', 'cat'].includes(oldPet.species ?? '') ? oldPet.species : 'other') as PetRec['species'];
      const pet = validate('pets', { id: newId(), createdAt: ts, updatedAt: ts, name: oldPet.name.slice(0, 40), breed: oldPet.breed, species, lifespan: oldPet.age, allergies: [], conditions: [] });
      await db.pets.add(pet); petId = pet.id; n++;
      await db.settings.put({ key: 'currentPetId', value: pet.id });
      await audit('pets', pet.id, 'migrate');
    }
    for (const h of history) {
      const rec = { id: newId(), createdAt: h.ts, updatedAt: h.ts, kind: h.kind, summary: h.summary, ...(petId ? { petId } : {}) } as ActivityRec;
      try { await db.t('activity').add(validate('activity', rec)); n++; } catch { /* skip malformed history rows */ }
    }
    for (const f of feedback) {
      const { ts, ...rest } = f;
      try { await db.t('feedback').add(validate('feedback', { ...rest, createdAt: ts, updatedAt: ts } as FeedbackRec)); n++; } catch { /* skip malformed */ }
    }
    for (const v of vets) {
      const ts = nowIso();
      try { await db.t('vets').add(validate('vets', { ...v, id: newId(), createdAt: ts, updatedAt: ts } as VetRec)); n++; } catch { /* skip malformed */ }
    }
    await db.settings.put({ key: 'migratedFromLocalStorage', value: nowIso() });
  });
  if (already) return { migrated: 0 };
  for (const k of Object.values(OLD_KEYS)) storage.removeItem(k);
  return { migrated: n };
}

// ---------- backup ----------

export interface Backup { app: 'petguide'; schemaVersion: number; exportedAt: string; checksum: string; data: Partial<Record<TableName, unknown[]>> }

/** JSON with sorted keys, so the checksum doesn't depend on property order. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().filter(k => (v as Record<string, unknown>)[k] !== undefined).map(k => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}
export async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function exportBackup(): Promise<Backup> {
  const data: Backup['data'] = {};
  for (const t of TABLES) data[t] = await db.t(t).toArray();
  return { app: 'petguide', schemaVersion: SCHEMA_VERSION, exportedAt: nowIso(), checksum: await sha256(canonical(data)), data };
}

export interface ImportPreview { ok: boolean; errors: string[]; counts: Partial<Record<TableName, { add: number; replace: number }>> }

/** Verifies format, version, checksum and every row. With dryRun (the default) nothing is written. */
export async function importBackup(raw: unknown, { dryRun = true } = {}): Promise<ImportPreview> {
  const errors: string[] = [];
  const b = raw as Backup;
  if (!b || b.app !== 'petguide' || typeof b.data !== 'object') return { ok: false, errors: ['This is not a PetGuide backup file'], counts: {} };
  if (!READABLE_VERSIONS.includes(b.schemaVersion)) return { ok: false, errors: [`Backup is schema version ${b.schemaVersion}; this app reads version ${SCHEMA_VERSION}`], counts: {} };
  if ((await sha256(canonical(b.data))) !== b.checksum) return { ok: false, errors: ['Checksum mismatch: the file was changed or is damaged'], counts: {} };
  const counts: ImportPreview['counts'] = {};
  const petIds = new Set([...(b.data.pets ?? []) as PetRec[], ...await db.pets.toArray()].map(p => p.id));
  for (const t of TABLES) {
    const rows = (b.data[t] ?? []) as { id: string; petId?: string }[];
    if (!Array.isArray(rows)) { errors.push(`${t}: not a list`); continue; }
    const existing = new Set((await db.t(t).bulkGet(rows.map(r => r.id))).filter(Boolean).map(r => r!.id));
    counts[t] = { add: rows.length - existing.size, replace: existing.size };
    rows.forEach((r, i) => {
      try { validate(t, r as never, new Date(b.exportedAt)); } catch (e) { errors.push(`${t}[${i}]: ${(e as Error).message}`); }
      if (r.petId && !petIds.has(r.petId)) errors.push(`${t}[${i}]: refers to a pet that isn't in the backup`);
    });
  }
  if (errors.length || dryRun) return { ok: !errors.length, errors: errors.slice(0, 20), counts };
  await db.transaction('rw', [...TABLES.map(t => db.t(t)), db.audit], async () => {
    for (const t of TABLES) {
      const rows = (b.data[t] ?? []) as { id: string }[];
      if (rows.length) await db.t(t).bulkPut(rows as never[]);
    }
    await audit('*', 'backup', 'import', `${b.exportedAt}`);
  });
  return { ok: true, errors: [], counts };
}

/** "Delete all my data": this database and the PetGuide keys in localStorage, except who is signed in and the theme. */
const KEEP_KEYS = ['petguide.session', 'petguide.theme'];
export async function deleteAllData(storage?: Pick<Storage, 'removeItem' | 'key' | 'length'>) {
  await db.transaction('rw', [...TABLES.map(t => db.t(t)), db.settings, db.audit], async () => {
    for (const t of TABLES) await db.t(t).clear();
    await db.settings.clear();
    await db.audit.clear();
  });
  if (storage) {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k?.startsWith('petguide.') && !KEEP_KEYS.includes(k)) keys.push(k); }
    keys.forEach(k => storage.removeItem(k));
  }
}
