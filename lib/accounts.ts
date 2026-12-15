// Local accounts. Each account gets its own IndexedDB database, so two people sharing a browser never see
// each other's pets in the app. Passwords are stored only as PBKDF2-SHA-256 hashes with a random salt per account,
// compared in constant time, and repeated wrong passwords make the next try wait. There is no server: an account
// lives in this browser, and a forgotten password can't be recovered (the data can, from a backup).
// The pets' data is NOT encrypted: anyone who can open this browser's storage (developer tools, the profile folder)
// can read it without the password. See docs/security.md.
import Dexie, { type Table } from 'dexie';
import { exportBackup, importBackup, useDatabase } from './db.ts';

export interface AccountRec {
  id: string;
  name: string;
  email: string; // stored lower-case
  salt: string; // hex
  hash: string; // hex
  iterations: number;
  dbName: string;
  createdAt: string;
  failedLogins?: number; // wrong passwords in a row
  lockedUntil?: string; // ISO; no password is checked before then
}

/** Signed-in state: an account id, or 'guest' for the device's shared database. */
export type Session = string;
export const GUEST: Session = 'guest';
export const GUEST_DB = 'petguide';
const SESSION_KEY = 'petguide.session';
const ITERATIONS = 210_000; // OWASP 2023 guidance for PBKDF2-HMAC-SHA256

class AccountsDB extends Dexie {
  accounts!: Table<AccountRec, string>;
  constructor(name: string) {
    super(name);
    this.version(1).stores({ accounts: 'id, &email' });
  }
}

let adb = new AccountsDB('petguide-accounts');
/** Tests use a fresh registry per run. */
export function useAccountsDatabase(name: string) { adb = new AccountsDB(name); return adb; }

export class AccountError extends Error {
  fields: Record<string, string>;
  constructor(fields: Record<string, string>) { super(Object.values(fields).join('; ')); this.name = 'AccountError'; this.fields = fields; }
}

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => new Uint8Array(s.match(/../g)!.map(h => parseInt(h, 16)));

export async function hashPassword(password: string, saltHex: string, iterations = ITERATIONS): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations }, key, 256);
  return hex(bits);
}

/** Field errors for the sign-up form (empty = valid). Shared by the form and createAccount. */
export function signUpProblems(x: { name: string; email: string; password: string }): Record<string, string> {
  const p: Record<string, string> = {};
  if (!x.name.trim() || x.name.trim().length > 40) p.name = 'Add your name (up to 40 characters)';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email.trim())) p.email = 'Enter an email address like name@example.com';
  if (x.password.length < 8) p.password = 'Use at least 8 characters';
  else if (x.password.length > 200) p.password = 'Use at most 200 characters';
  return p;
}

export const listAccounts = () => adb.accounts.orderBy('email').toArray();
export const getAccount = (id: string) => adb.accounts.get(id);

/** Creates an account. With adoptGuest, the pets and records already on this device (guest mode) are copied in. */
export async function createAccount(x: { name: string; email: string; password: string }, { adoptGuest = false } = {}): Promise<AccountRec> {
  const problems = signUpProblems(x);
  if (Object.keys(problems).length) throw new AccountError(problems);
  const email = x.email.trim().toLowerCase();
  if (await adb.accounts.where('email').equals(email).first()) throw new AccountError({ email: 'An account with this email already exists on this device. Log in instead.' });
  const id = crypto.randomUUID();
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const acc: AccountRec = { id, name: x.name.trim(), email, salt, hash: await hashPassword(x.password, salt), iterations: ITERATIONS, dbName: `petguide-${id}`, createdAt: new Date().toISOString() };
  if (adoptGuest) {
    useDatabase(GUEST_DB);
    const backup = await exportBackup();
    useDatabase(acc.dbName);
    const r = await importBackup(backup, { dryRun: false });
    if (!r.ok) throw new AccountError({ form: `Your guest data could not be copied: ${r.errors[0]}` });
  }
  await adb.accounts.add(acc);
  return acc;
}

/** Compares two hex digests without stopping at the first difference, so the time taken says nothing about how
 *  much of a guess was right. */
export function sameDigest(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Seconds to wait after `fails` wrong passwords in a row: none for the first 3, then 5 s doubling up to 15 minutes. */
export const backoffSeconds = (fails: number) => (fails < 3 ? 0 : Math.min(5 * 2 ** (fails - 3), 900));

const NO_MATCH = 'That email and password don\'t match an account on this device.';

export async function logIn(email: string, password: string, now = new Date()): Promise<AccountRec> {
  const acc = await adb.accounts.where('email').equals(email.trim().toLowerCase()).first();
  // Same message for an unknown email and a wrong password; an unknown email still pays for one hash.
  if (!acc) { await hashPassword(password, '00'.repeat(16)); throw new AccountError({ form: NO_MATCH }); }
  const wait = acc.lockedUntil ? Math.ceil((Date.parse(acc.lockedUntil) - now.getTime()) / 1000) : 0;
  if (wait > 0) throw new AccountError({ form: `Too many wrong passwords. Try again in ${wait < 60 ? `${wait} seconds` : `${Math.ceil(wait / 60)} minutes`}.` });
  if (!sameDigest(await hashPassword(password, acc.salt, acc.iterations), acc.hash)) {
    const failedLogins = (acc.failedLogins ?? 0) + 1;
    const lock = backoffSeconds(failedLogins);
    await adb.accounts.update(acc.id, { failedLogins, lockedUntil: lock ? new Date(now.getTime() + lock * 1000).toISOString() : undefined });
    throw new AccountError({ form: NO_MATCH });
  }
  if (acc.failedLogins) await adb.accounts.update(acc.id, { failedLogins: 0, lockedUntil: undefined });
  return { ...acc, failedLogins: 0, lockedUntil: undefined };
}

export async function renameAccount(id: string, name: string) {
  if (!name.trim() || name.trim().length > 40) throw new AccountError({ name: 'Add your name (up to 40 characters)' });
  await adb.accounts.update(id, { name: name.trim() });
}

/** Deletes the account and its whole database. */
export async function deleteAccount(id: string) {
  const acc = await adb.accounts.get(id);
  if (!acc) return;
  await Dexie.delete(acc.dbName);
  await adb.accounts.delete(id);
}

export const dbNameFor = async (s: Session) => (s === GUEST ? GUEST_DB : (await adb.accounts.get(s))?.dbName);

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export const getSession = (st: Store): Session | null => st.getItem(SESSION_KEY);
export const setSession = (st: Store, s: Session) => st.setItem(SESSION_KEY, s);
export const clearSession = (st: Store) => st.removeItem(SESSION_KEY);
