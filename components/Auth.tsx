// After the intro: create a local account, log in, or carry on as a guest. Accounts live in this browser only;
// each has its own database, so people sharing a device keep their pets apart. The data is not encrypted, and the
// screen says so.
import React, { useEffect, useState } from 'react';
import { AccountError, GUEST, GUEST_DB, createAccount, listAccounts, logIn, signUpProblems, type Session } from '../lib/accounts';
import { db, useDatabase } from '../lib/db';
import { Button, Field, inputCls, ErrorText } from './ui';
import { PawPrintIcon } from './icons/PawPrintIcon';

type Mode = 'signup' | 'login';

export const Auth: React.FC<{ onSignedIn: (s: Session) => void }> = ({ onSignedIn }) => {
  const [mode, setMode] = useState<Mode>('signup');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [guestPets, setGuestPets] = useState(0);
  const [adopt, setAdopt] = useState(true);

  // Returning visitors with accounts land on "Log in"; pets added as a guest can move into a new account.
  useEffect(() => {
    let live = true;
    (async () => {
      const [accounts, pets] = await Promise.all([listAccounts(), (useDatabase(GUEST_DB), db.pets.count())]);
      if (!live) return;
      if (accounts.length) setMode('login');
      setGuestPets(pets);
    })().catch(e => console.error('Could not read local accounts', e));
    return () => { live = false; };
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(f => ({ ...f, [k]: e.target.value }));
    if (errors[k] || errors.form) setErrors(({ [k]: _drop, form: _f, ...rest }) => rest); // eslint-disable-line @typescript-eslint/no-unused-vars
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'signup') {
      const p = signUpProblems(form);
      if (Object.keys(p).length) { setErrors(p); document.getElementById(`auth-${Object.keys(p)[0]}`)?.focus(); return; }
    } else if (!form.email.trim() || !form.password) {
      setErrors({ form: 'Enter your email and password.' });
      return;
    }
    setBusy(true);
    try {
      const acc = mode === 'signup' ? await createAccount(form, { adoptGuest: adopt && guestPets > 0 }) : await logIn(form.email, form.password);
      onSignedIn(acc.id);
    } catch (err) {
      setErrors(err instanceof AccountError ? err.fields : { form: 'Something went wrong while saving. Try again.' });
      if (!(err instanceof AccountError)) console.error(err);
      setBusy(false);
    }
  };

  const switchTo = (m: Mode) => { setMode(m); setErrors({}); };

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Photo panel: a band on phones, half the screen on desktop */}
      <div className="theme-light relative h-56 sm:h-72 lg:h-auto overflow-hidden">
        <img src={`${import.meta.env.BASE_URL}media/collage-dog.jpg`} alt="" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-brand-950/80 via-brand-950/20 to-transparent" aria-hidden="true" />
        <div className="absolute bottom-0 inset-x-0 p-6 sm:p-10 text-white">
          <span className="inline-flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-peach-400 grid place-items-center"><PawPrintIcon className="w-5 h-5" /></span>
            <span className="font-display text-xl font-bold tracking-[-0.02em]">PetGuide</span>
          </span>
          <p className="hidden lg:block mt-6 font-display text-4xl font-semibold leading-tight tracking-[-0.02em] max-w-md">Everything about your pet's care, kept in one calm place.</p>
          <p className="hidden lg:block mt-3 text-white/85 max-w-md">Records, reminders and everyday advice. Your data stays on this device.</p>
        </div>
      </div>

      <main className="px-5 sm:px-10 py-8 sm:py-12 flex lg:items-center justify-center">
        <div className="w-full max-w-md">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-slate-900">{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h1>
          <p className="mt-2 text-slate-600">
            {mode === 'signup' ? 'Your account and pets are saved in this browser. Nothing is sent to a server.' : 'Log in to see your pets on this device.'}
          </p>
          <p className="mt-2 text-sm text-slate-600">
            Your password keeps your pets apart from other people who use PetGuide in this browser. It doesn't encrypt them: someone who can open this browser's stored files could still read them.
          </p>

          <div className="mt-6 inline-flex p-1 rounded-full bg-raised border border-slate-200" role="tablist" aria-label="Account">
            {(['signup', 'login'] as Mode[]).map(m => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => switchTo(m)}
                className={`press h-10 px-5 rounded-full text-sm font-semibold ${mode === m ? 'bg-surface text-slate-900 shadow-lift' : 'text-slate-600 hover:text-slate-900'}`}>
                {m === 'signup' ? 'Create account' : 'Log in'}
              </button>
            ))}
          </div>

          <form onSubmit={submit} noValidate className="mt-6 space-y-4">
            {mode === 'signup' && (
              <Field id="auth-name" label="Your name" error={errors.name}>
                <input name="name" autoComplete="name" className={inputCls(!!errors.name)} value={form.name} onChange={set('name')} />
              </Field>
            )}
            <Field id="auth-email" label="Email" error={errors.email}>
              <input name="email" type="email" autoComplete="email" inputMode="email" className={inputCls(!!errors.email)} value={form.email} onChange={set('email')} />
            </Field>
            <Field id="auth-password" label="Password" error={errors.password} hint={mode === 'signup' ? 'At least 8 characters. It can\'t be reset, so keep a backup of your data from Settings.' : undefined}>
              <input name="password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} className={inputCls(!!errors.password)} value={form.password} onChange={set('password')} />
            </Field>

            {mode === 'signup' && guestPets > 0 && (
              <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-surface p-4 cursor-pointer">
                <input type="checkbox" name="adopt" checked={adopt} onChange={e => setAdopt(e.target.checked)} className="mt-0.5 w-5 h-5 accent-brand-600" />
                <span className="text-sm text-slate-700">
                  <span className="block font-semibold text-slate-900">Bring my {guestPets === 1 ? 'pet' : `${guestPets} pets`} into this account</span>
                  A copy of everything added in guest mode on this device.
                </span>
              </label>
            )}

            {errors.form && <ErrorText className="text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{errors.form}</ErrorText>}

            <Button type="submit" disabled={busy} className="w-full h-12" aria-busy={busy}>
              {busy && <span className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin" aria-hidden="true" />}
              {mode === 'signup' ? (busy ? 'Creating your account…' : 'Create account') : (busy ? 'Logging in…' : 'Log in')}
            </Button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-200">
            <Button tone="secondary" className="w-full" onClick={() => onSignedIn(GUEST)}>Continue without an account</Button>
            <p className="mt-2 text-xs text-slate-500 text-center">Guest data is shared by anyone using this browser.</p>
          </div>
        </div>
      </main>
    </div>
  );
};
