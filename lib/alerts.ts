// Alert rules. Pure: give it the data and a clock, get alerts back. Runs on load and every minute in the app.
import type { PetRec, WeightRec, MedicationRec, VaccinationRec, ReminderRec, SymptomCheckRec, ScanRec, VetRec } from './schema.ts';
import { fmtKg } from './schema.ts';

export type AlertLevel = 'urgent' | 'warning' | 'info';
export interface Alert {
  id: string; // stable, so the app can tell new alerts from ones already shown
  level: AlertLevel;
  petId: string;
  title: string;
  detail: string;
  action?: 'vet_finder' | 'reminders' | 'health_log' | 'pet_profile';
  phone?: string;
  dueAt?: string; // ISO; set for doses, reminders and vaccinations so the notifications centre can group them
}

export interface AlertInput {
  pets: PetRec[]; weights: WeightRec[]; medications: MedicationRec[]; vaccinations: VaccinationRec[];
  reminders: ReminderRec[]; symptomChecks: SymptomCheckRec[]; skinScans: ScanRec[]; vets: VetRec[];
}

const DAY = 86_400_000;
const OVERDUE_AFTER = 60 * 60_000; // an hour past due counts as overdue
const day = (d: Date) => d.toISOString().slice(0, 10);
// 'YYYY-MM-DD' -> '4 Dec' for alert text shown to people
const shortDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const parseDay = (s: string) => new Date(s + 'T00:00:00');
const fmtTime = (d: Date) => d.toTimeString().slice(0, 5);

/** The latest scheduled dose time at or before `now`, or undefined if none yet (or the course has ended). */
export function lastDoseDue(m: MedicationRec, now: Date): Date | undefined {
  const start = parseDay(m.start);
  if (now < start) return undefined;
  const end = m.end ? new Date(parseDay(m.end).getTime() + DAY - 1) : undefined;
  const ref = end && now > end ? end : now;
  const times = [...m.times].sort();
  // walk back over dosing days (at most everyNDays+1 days) to find the latest slot <= ref
  for (let back = 0; back <= m.everyNDays; back++) {
    const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - back);
    const daysFromStart = Math.round((d.getTime() - start.getTime()) / DAY);
    if (daysFromStart < 0) break;
    if (daysFromStart % m.everyNDays !== 0) continue;
    for (let i = times.length - 1; i >= 0; i--) {
      const [h, min] = times[i].split(':').map(Number);
      const slot = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, min);
      if (slot <= ref) return slot;
    }
  }
  return undefined;
}

/** Change between the earliest weigh-in in the 30 days before the latest one and the latest. `fast` when it is over
 *  10%, or over 2% a week across at least two weeks (faster than the slow 1-2% a week loss the "Overweight pets"
 *  care note recommends). Undefined with fewer than two weigh-ins in that window. */
export function weightTrend(weights: WeightRec[]): { first: WeightRec; last: WeightRec; change: number; days: number; perWeek: number; fast: boolean } | undefined {
  const ws = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const last = ws[ws.length - 1];
  if (!last) return undefined;
  const windowStart = parseDay(last.date).getTime() - 30 * DAY;
  const first = ws.find(w => parseDay(w.date).getTime() >= windowStart && w !== last);
  if (!first) return undefined;
  const days = Math.max(0, Math.round((parseDay(last.date).getTime() - parseDay(first.date).getTime()) / DAY));
  const change = (last.kg - first.kg) / first.kg;
  const perWeek = days ? change / (days / 7) : 0;
  return { first, last, change, days, perWeek, fast: Math.abs(change) > 0.1 || (days >= 14 && Math.abs(perWeek) > 0.02) };
}

export function computeAlerts(x: AlertInput, now: Date): Alert[] {
  const out: Alert[] = [];
  const name = (petId: string) => x.pets.find(p => p.id === petId)?.name ?? 'your pet';
  const vetFor = (petId: string) => x.vets.find(v => v.petId === petId && v.phone) ?? x.vets.find(v => v.phone);

  // 1. medications due or overdue
  for (const m of x.medications) {
    const due = lastDoseDue(m, now);
    if (!due) continue;
    if (m.lastGivenAt && new Date(m.lastGivenAt) >= due) continue;
    const late = now.getTime() - due.getTime();
    if (late > DAY) continue; // a missed dose from yesterday is replaced by today's
    out.push({ id: `med:${m.id}:${due.toISOString()}`, level: late > OVERDUE_AFTER ? 'warning' : 'info', petId: m.petId,
      title: `${m.name} ${late > OVERDUE_AFTER ? 'overdue' : 'due'} for ${name(m.petId)}`, detail: `${m.dose} at ${fmtTime(due)}`, action: 'health_log', dueAt: due.toISOString() });
  }

  // 2. reminders due or overdue
  for (const r of x.reminders) {
    if (r.done) continue;
    const due = new Date(r.dueAt);
    if (due > now) continue;
    const late = now.getTime() - due.getTime();
    out.push({ id: `rem:${r.id}:${r.dueAt}`, level: late > OVERDUE_AFTER ? 'warning' : 'info', petId: r.petId,
      title: `${r.title}${late > OVERDUE_AFTER ? ' (overdue)' : ''}`, detail: `For ${name(r.petId)}, due ${due.toLocaleString()}`, action: 'reminders', dueAt: r.dueAt });
  }

  // 3. vaccinations due within 14 days or overdue (only the latest record per vaccine name counts)
  const latestVax = new Map<string, VaccinationRec>();
  for (const v of x.vaccinations) {
    const k = `${v.petId}|${v.name.toLowerCase()}`;
    if (!latestVax.has(k) || latestVax.get(k)!.date < v.date) latestVax.set(k, v);
  }
  for (const v of latestVax.values()) {
    if (!v.nextDue) continue;
    const days = Math.round((parseDay(v.nextDue).getTime() - parseDay(day(now)).getTime()) / DAY);
    if (days > 14) continue;
    out.push({ id: `vax:${v.id}:${v.nextDue}`, level: days < 0 ? 'warning' : 'info', petId: v.petId,
      title: days < 0 ? `${v.name} vaccination overdue` : `${v.name} vaccination due ${days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`}`,
      detail: `${name(v.petId)}, due ${shortDate(v.nextDue)}`, action: 'health_log', dueAt: parseDay(v.nextDue).toISOString() });
  }

  for (const pet of x.pets) {
    const ws = x.weights.filter(w => w.petId === pet.id).sort((a, b) => a.date.localeCompare(b.date));
    // 4. weight changing fast (see weightTrend)
    const trend = weightTrend(ws);
    if (trend?.fast) {
      const { first, last, change } = trend;
      out.push({ id: `wchg:${pet.id}:${first.id}:${last.id}`, level: 'warning', petId: pet.id,
        title: `${pet.name}'s weight ${change > 0 ? 'rose' : 'fell'} ${Math.round(Math.abs(change) * 100)}% in ${trend.days} days`,
        detail: `${fmtKg(first.kg)} on ${shortDate(first.date)} to ${fmtKg(last.kg)} on ${shortDate(last.date)}. Unplanned changes like this are worth a vet check.`, action: 'pet_profile' });
    }
    // 5. no weight logged in 30 days
    const lastW = ws[ws.length - 1];
    if (!lastW || now.getTime() - parseDay(lastW.date).getTime() > 30 * DAY) {
      out.push({ id: `wnone:${pet.id}:${day(now)}`, level: 'info', petId: pet.id,
        title: lastW ? `No weight logged for ${pet.name} in a month` : `Log ${pet.name}'s weight`,
        detail: 'A monthly weigh-in helps catch changes early.', action: 'pet_profile' });
    }
    // 6. same symptom category 3+ times in 7 days
    const recent = x.symptomChecks.filter(s => s.petId === pet.id && now.getTime() - new Date(s.createdAt).getTime() <= 7 * DAY);
    const byCat = new Map<string, number>();
    recent.forEach(s => byCat.set(s.category, (byCat.get(s.category) ?? 0) + 1));
    for (const [cat, n] of byCat) {
      if (n >= 3) out.push({ id: `rep:${pet.id}:${cat}:${day(now)}`, level: 'warning', petId: pet.id,
        title: `${cat} came up ${n} times this week`, detail: `Repeated ${cat.toLowerCase()} for ${pet.name} is a good reason to book a vet visit.`, action: 'vet_finder' });
    }
    // 7. any Emergency result in the last 24 hours
    const emergencies = [...x.symptomChecks, ...x.skinScans].filter(s => s.petId === pet.id && s.urgency === 'Emergency' && now.getTime() - new Date(s.createdAt).getTime() <= DAY);
    if (emergencies.length) {
      const e = emergencies.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      const vet = vetFor(pet.id);
      out.push({ id: `emg:${e.id}`, level: 'urgent', petId: pet.id, title: `Emergency signs reported for ${pet.name}`,
        detail: vet ? `Call ${vet.name} on ${vet.phone}, or go to the nearest emergency clinic.` : 'Go to the nearest emergency vet now.',
        action: 'vet_finder', phone: vet?.phone });
    }
  }

  const rank: Record<AlertLevel, number> = { urgent: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

/** Next occurrence for a repeating reminder after it's marked done: the first one after `now`, so a reminder
 *  that was missed for a week doesn't come straight back as overdue. */
export function nextDue(dueAt: string, repeat: ReminderRec['repeat'], now = new Date()): string | undefined {
  if (repeat === 'none') return undefined;
  const d = new Date(dueAt);
  const step = () => {
    if (repeat === 'daily') d.setDate(d.getDate() + 1);
    if (repeat === 'weekly') d.setDate(d.getDate() + 7);
    if (repeat === 'monthly') d.setMonth(d.getMonth() + 1);
    if (repeat === 'quarterly') d.setMonth(d.getMonth() + 3);
  };
  do step(); while (d <= now);
  return d.toISOString();
}

/** Snooze choices: an hour from now, and 9:00 the next morning. Between midnight and 9:00 the next morning is
 *  later today, and the label says so. */
export function snoozeOptions(now: Date): { label: string; spoken: string; until: Date }[] {
  const nine = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9);
  const today = now < nine;
  const until = today ? nine : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9);
  const time = until.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return [
    { label: 'Snooze 1 h', spoken: 'an hour from now', until: new Date(now.getTime() + 3_600_000) },
    { label: `${today ? 'Today' : 'Tomorrow'} ${time}`, spoken: `${time} ${today ? 'this morning' : 'tomorrow morning'}`, until },
  ];
}

/** Open reminders due in the next `days` days, as alerts, so the notifications centre can list what's coming. */
export function upcomingReminders(reminders: ReminderRec[], pets: PetRec[], now: Date, days = 7): Alert[] {
  const end = now.getTime() + days * DAY;
  return reminders.filter(r => !r.done && new Date(r.dueAt).getTime() > now.getTime() && new Date(r.dueAt).getTime() <= end)
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .map(r => ({ id: `rem:${r.id}:${r.dueAt}`, level: 'info' as const, petId: r.petId, title: r.title, dueAt: r.dueAt, action: 'reminders' as const,
      detail: `For ${pets.find(p => p.id === r.petId)?.name ?? 'your pet'}, ${new Date(r.dueAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` }));
}

/** Notifications centre groups: overdue (over an hour late), today (due today, or no due time such as an emergency or a
 *  weight change) and upcoming (later than today). Emergencies always lead "today". */
export function groupAlerts(alerts: Alert[], now: Date): { overdue: Alert[]; today: Alert[]; upcoming: Alert[] } {
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const g = { overdue: [] as Alert[], today: [] as Alert[], upcoming: [] as Alert[] };
  for (const a of alerts) {
    const t = a.dueAt ? new Date(a.dueAt).getTime() : undefined;
    if (a.level === 'urgent' || t === undefined) g.today.push(a);
    else if (now.getTime() - t > OVERDUE_AFTER || (a.id.startsWith('vax:') && t < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime())) g.overdue.push(a);
    else if (t < endOfDay) g.today.push(a);
    else g.upcoming.push(a);
  }
  const rank: Record<AlertLevel, number> = { urgent: 0, warning: 1, info: 2 };
  const byTime = (a: Alert, b: Alert) => rank[a.level] - rank[b.level] || (a.dueAt ?? '').localeCompare(b.dueAt ?? '');
  g.overdue.sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? '')); g.today.sort(byTime); g.upcoming.sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''));
  return g;
}
