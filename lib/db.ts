// Local database (IndexedDB via Dexie). Every write is validated, timestamped and audited in the same transaction.
import Dexie, { type Table } from 'dexie';
import {
  TABLES, PET_CHILDREN, validate, shapeProblem, knownFields, ValidationError,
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
    // A field this version doesn't know (only possible in a record changed by hand) must not block the edit.
    const { rec: known, dropped } = knownFields(table, cur);
    const rec = validate(table, { ...known, ...patch, id, createdAt: cur.createdAt, updatedAt: nowIso() } as Partial<Tables[T]>);
    await db.t(table).put(rec);
    await audit(table, id, 'update', Object.keys(patch).join(',') + (dropped.length ? `; dropped unknown ${dropped.join(',')}`.slice(0, 200) : ''));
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
  // Only known fields, so a backup this app makes is always one it can restore.
  for (const t of TABLES) data[t] = (await db.t(t).toArray()).map(r => knownFields(t, r).rec);
  return { app: 'petguide', schemaVersion: SCHEMA_VERSION, exportedAt: nowIso(), checksum: await sha256(canonical(data)), data };
}

export interface ImportPreview { ok: boolean; errors: string[]; counts: Partial<Record<TableName, { add: number; replace: number }>> }

/** Largest backup file accepted, and most records in one. Far above a real backup (photos are small JPEGs). */
export const MAX_BACKUP_BYTES = 50_000_000;
const MAX_ROWS = 50_000;
const BACKUP_KEYS = ['app', 'schemaVersion', 'exportedAt', 'checksum', 'data'];
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

/** A backup file's text as JSON, or why it was refused (too large, not JSON). Check the file size before reading it too. */
export function parseBackup(text: string): { raw: unknown } | { error: string } {
  if (text.length > MAX_BACKUP_BYTES) return { error: 'This file is too large to be a PetGuide backup' };
  try { return { raw: JSON.parse(text) }; } catch { return { error: 'This file isn\'t a PetGuide backup' }; }
}

/** Verifies the format (only known fields, types and lengths), version, checksum and every row, then writes all of it
 *  in one transaction or nothing. With dryRun (the default) nothing is written. */
export async function importBackup(raw: unknown, { dryRun = true } = {}): Promise<ImportPreview> {
  const fail = (e: string): ImportPreview => ({ ok: false, errors: [e], counts: {} });
  if (!isObj(raw) || raw.app !== 'petguide' || !isObj(raw.data)) return fail('This is not a PetGuide backup file');
  const extra = Object.keys(raw).find(k => !BACKUP_KEYS.includes(k));
  if (extra !== undefined) return fail(`Unexpected field in the backup: "${extra.slice(0, 40)}"`);
  const b = raw as unknown as Backup;
  if (typeof b.schemaVersion !== 'number' || !READABLE_VERSIONS.includes(b.schemaVersion)) return fail(`Backup is schema version ${String(b.schemaVersion).slice(0, 10)}; this app reads version ${SCHEMA_VERSION}`);
  if (typeof b.checksum !== 'string' || typeof b.exportedAt !== 'string' || Number.isNaN(Date.parse(b.exportedAt))) return fail('The backup is missing its date or checksum');
  const unknownTable = Object.keys(b.data).find(k => !(TABLES as string[]).includes(k));
  if (unknownTable !== undefined) return fail(`Unknown kind of record in the backup: "${unknownTable.slice(0, 40)}"`);
  const errors: string[] = [];
  let total = 0;
  for (const t of TABLES) {
    const rows = b.data[t] ?? [];
    if (!Array.isArray(rows)) return fail(`${t}: not a list`);
    total += rows.length;
    if (total > MAX_ROWS) return fail(`The backup has more than ${MAX_ROWS} records`);
    rows.forEach((r, i) => { const p = shapeProblem(t, r); if (p) errors.push(`${t}[${i}]: ${p}`); });
  }
  if (errors.length) return { ok: false, errors: errors.slice(0, 20), counts: {} };
  if ((await sha256(canonical(b.data))) !== b.checksum) return fail('Checksum mismatch: the file was changed or is damaged');
  const counts: ImportPreview['counts'] = {};
  const petIds = new Set([...(b.data.pets ?? []) as PetRec[], ...await db.pets.toArray()].map(p => p.id));
  for (const t of TABLES) {
    const rows = (b.data[t] ?? []) as { id: string; petId?: string }[];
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

/** "Delete all my data": this database, the PetGuide keys in localStorage (except the theme and that the intro was seen) and
 *  in sessionStorage, and any caches named in `cacheNames` (Settings passes the saved image models when ticked). */
const KEEP_KEYS = ['petguide.started', 'petguide.theme'];
type Keyed = Pick<Storage, 'removeItem' | 'key' | 'length'>;
export async function deleteAllData(storage?: Keyed, o: { session?: Keyed; cacheNames?: string[] } = {}) {
  await db.transaction('rw', [...TABLES.map(t => db.t(t)), db.settings, db.audit], async () => {
    for (const t of TABLES) await db.t(t).clear();
    await db.settings.clear();
    await db.audit.clear();
  });
  const wipe = (st: Keyed, keep: string[]) => {
    const keys: string[] = [];
    for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k?.startsWith('petguide.') && !keep.includes(k)) keys.push(k); }
    keys.forEach(k => st.removeItem(k));
  };
  if (storage) wipe(storage, KEEP_KEYS);
  if (o.session) wipe(o.session, []);
  if (o.cacheNames?.length && typeof caches !== 'undefined') await Promise.all(o.cacheNames.map(n => caches.delete(n)));
}

/** PetGuide had local accounts until December 2026, each with its own database. A browser that still has them gets
 *  every account's pets and records moved into the one database (`into`); then the account databases and the
 *  registry with the password hashes are deleted. If a move fails nothing is deleted, and it is tried again next time. */
export async function foldOldAccounts(registry = 'petguide-accounts', into = 'petguide'): Promise<number> {
  if (!(await Dexie.exists(registry))) return 0;
  const reg = new Dexie(registry);
  reg.version(1).stores({ accounts: 'id, &email' });
  const accounts = (await reg.table('accounts').toArray()) as { dbName: string }[];
  reg.close();
  for (const { dbName } of accounts) {
    if (!(await Dexie.exists(dbName))) continue;
    useDatabase(dbName);
    const backup = await exportBackup();
    db.close();
    useDatabase(into);
    const r = await importBackup(backup, { dryRun: false });
    if (!r.ok) throw new Error(`Couldn't move ${dbName}: ${r.errors[0]}`);
    await Dexie.delete(dbName);
  }
  await Dexie.delete(registry);
  useDatabase(into);
  return accounts.length;
}
