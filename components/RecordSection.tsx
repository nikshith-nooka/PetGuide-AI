// A list of one kind of record (medications, vaccinations, reminders...) with add / edit in a sheet,
// inline validation from lib/schema, and delete with undo. Each screen only describes its fields.
import React, { useState } from 'react';
import { create, update, remove, restore, type Input } from '../lib/db';
import { fieldProblems, ValidationError, type TableName, type Tables } from '../lib/schema';
import { Modal, Field, inputCls, Button, EmptyState, ConfirmDialog, useToast } from './ui';
import { PlusIcon, TrashIcon } from './icons/ShellIcons';

type Icon = React.ReactElement<{ className?: string }>;
export type Draft = Record<string, string>;

export interface FieldDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'datetime' | 'select' | 'textarea';
  options?: [value: string, label: string][];
  placeholder?: string;
  hint?: string;
  wide?: boolean;
  /** For date inputs: the latest allowed day (YYYY-MM-DD). */
  max?: string;
}

/** Local "YYYY-MM-DDTHH:MM" for <input type="datetime-local"> and back. */
export const isoToLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
export const localToIso = (v: string) => (v ? new Date(v).toISOString() : '');
export const today = () => isoToLocal(new Date().toISOString()).slice(0, 10);
const blank = (v: string) => (v.trim() === '' ? undefined : v.trim());
export const opt = blank;
export const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

interface Props<T extends TableName> {
  table: T;
  petId: string;
  title: string;
  noun: string;
  empty: { icon: Icon; title: string; body: string };
  fields: FieldDef[];
  defaults: () => Draft;
  toInput: (d: Draft) => Record<string, unknown>;
  fromRecord: (r: Tables[T]) => Draft;
  rows: Tables[T][] | undefined;
  renderRow: (r: Tables[T]) => React.ReactNode;
  rowActions?: (r: Tables[T]) => React.ReactNode;
  describe: (r: Tables[T]) => string;
  headerExtra?: React.ReactNode;
}

export function RecordSection<T extends TableName>(p: Props<T>) {
  const toast = useToast();
  const [editing, setEditing] = useState<{ id?: string; draft: Draft } | null>(null);
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  // The record stays set while the dialog plays its exit animation; `confirmOpen` drives visibility.
  const [confirm, setConfirm] = useState<Tables[T] | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [open, setOpen] = useState(false);

  const record = (d: Draft) => ({ ...p.toInput(d), petId: p.petId, id: 'draft', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  const live = editing ? fieldProblems(p.table, record(editing.draft) as unknown as Partial<Tables[T]>) : {};
  const errorFor = (k: string) => (submitted || touched.has(k) ? live[k] ?? serverErrors[k] : undefined);

  const start = (id?: string, draft?: Draft) => {
    setEditing({ id, draft: draft ?? p.defaults() });
    setTouched(new Set()); setSubmitted(false); setServerErrors({}); setOpen(true);
  };
  const close = () => setOpen(false);
  const set = (k: string, v: string) => setEditing(e => (e ? { ...e, draft: { ...e.draft, [k]: v } } : e));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSubmitted(true);
    if (Object.keys(live).length) {
      (document.getElementById(`${p.table}-${Object.keys(live).find(k => p.fields.some(f => f.key === k))}`) as HTMLElement | null)?.focus();
      return;
    }
    try {
      const data = { ...p.toInput(editing.draft), petId: p.petId } as unknown as Input<T>;
      if (editing.id) await update(p.table, editing.id, data);
      else await create(p.table, data);
      toast({ title: editing.id ? `${p.noun} updated` : `${p.noun} added`, tone: 'success' });
      close();
    } catch (err) {
      if (err instanceof ValidationError) setServerErrors(err.fields);
      else toast({ title: 'Could not save', detail: (err as Error).message, tone: 'warning' });
    }
  };

  const doDelete = async (r: Tables[T]) => {
    setConfirmOpen(false);
    const snap = await remove(p.table, r.id);
    toast({ title: `Deleted ${p.describe(r)}`, action: { label: 'Undo', onClick: () => { restore(snap); } } });
  };

  const input = (f: FieldDef) => {
    const v = editing?.draft[f.key] ?? '';
    const err = errorFor(f.key);
    const common = { value: v, onBlur: () => setTouched(t => new Set(t).add(f.key)), className: inputCls(!!err) };
    if (f.type === 'select') return <select {...common} onChange={e => set(f.key, e.target.value)}>{f.options!.map(([val, l]) => <option key={val} value={val}>{l}</option>)}</select>;
    if (f.type === 'textarea') return <textarea {...common} className={`${common.className} h-24 py-2.5`} placeholder={f.placeholder} onChange={e => set(f.key, e.target.value)} />;
    return <input {...common} type={f.type === 'datetime' ? 'datetime-local' : f.type} max={f.max} step={f.type === 'number' ? 'any' : undefined}
      inputMode={f.type === 'number' ? 'decimal' : undefined} placeholder={f.placeholder} onChange={e => set(f.key, e.target.value)} />;
  };

  return (
    <section aria-labelledby={`${p.table}-h`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 id={`${p.table}-h`} className="font-display text-lg font-semibold text-slate-900">{p.title}</h2>
        <div className="flex items-center gap-2">
          {p.headerExtra}
          <Button onClick={() => start()} className="h-10 px-4"><PlusIcon className="w-4 h-4" />Add</Button>
        </div>
      </div>
      <div className="rounded-2xl bg-surface border border-slate-200">
        {p.rows === undefined ? (
          <div className="p-5 space-y-3" aria-hidden="true">{[0, 1].map(i => <div key={i} className="h-12 rounded-xl bg-slate-200/80 animate-pulse" />)}</div>
        ) : p.rows.length === 0 ? (
          <EmptyState icon={p.empty.icon} title={p.empty.title} action={<Button tone="secondary" onClick={() => start()}><PlusIcon className="w-4 h-4" />Add {p.noun.toLowerCase()}</Button>}>{p.empty.body}</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-200">
            {p.rows.map((r, i) => (
              <li key={r.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 px-5 py-4 animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}>
                <div className="flex-1 min-w-0">{p.renderRow(r)}</div>
                <div className="flex items-center gap-1 shrink-0">
                  {p.rowActions?.(r)}
                  <button onClick={() => start(r.id, p.fromRecord(r))} className="h-10 px-3 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900" aria-label={`Edit ${p.describe(r)}`}>Edit</button>
                  <button onClick={() => { setConfirm(r); setConfirmOpen(true); }} className="w-10 h-10 grid place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700" aria-label={`Delete ${p.describe(r)}`}><TrashIcon className="w-5 h-5" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal open={open} onClose={close} title={editing?.id ? `Edit ${p.noun.toLowerCase()}` : `Add ${p.noun.toLowerCase()}`}>
        {editing && (
          <form id={`${p.table}-form`} onSubmit={save} noValidate className="grid sm:grid-cols-2 gap-4">
            {p.fields.map(f => (
              <Field key={f.key} id={`${p.table}-${f.key}`} label={f.label} error={errorFor(f.key)} hint={f.hint} className={f.wide ? 'sm:col-span-2' : ''}>
                {input(f)}
              </Field>
            ))}
            <div className="sm:col-span-2 mt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <Button type="button" tone="secondary" onClick={close}>Cancel</Button>
              <Button type="submit">{editing.id ? 'Save changes' : `Add ${p.noun.toLowerCase()}`}</Button>
            </div>
          </form>
        )}
      </Modal>
      <ConfirmDialog open={confirmOpen} title={`Delete ${confirm ? p.describe(confirm) : ''}?`} confirmLabel="Delete"
        body="You can undo this for a few seconds afterwards." onConfirm={() => confirm && doDelete(confirm)} onCancel={() => setConfirmOpen(false)} />
    </section>
  );
}
