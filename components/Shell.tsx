import React, { useEffect, useRef, useState } from 'react';
import { Pet, FeatureView } from '../types';
import type { Alert } from '../lib/alerts';
import { Skeleton } from './ui';
import { PawPrintIcon } from './icons/PawPrintIcon';
import { StethoscopeIcon, ChatBubbleIcon, NutritionIcon, VetIcon, GroomingIcon, SearchIcon, FirstAidIcon, BookOpenIcon } from './icons/FeatureIcons';
import { HomeIcon, BellIcon, MoonIcon, SunIcon, ChartIcon, GridIcon, PlusIcon, ClipboardIcon, ClockIcon, UserIcon, CheckIcon, ChevronUpDownIcon, PhoneOutlineIcon } from './icons/ShellIcons';
import { CloseIcon } from './icons/ActionIcons';

export type ShellView = 'dashboard' | FeatureView;

export interface NavItem { view: FeatureView; label: string; blurb: string; icon: React.ReactElement<{ className?: string }> }
export interface NavGroup { name: string; tile: string; items: NavItem[] }

// Grouped by what the owner is trying to do; the dashboard and sidebar share this list.
export const NAV: NavGroup[] = [
  { name: 'My pet', tile: 'bg-indigo-100 text-indigo-700', items: [
    { view: 'pet_profile', label: 'Profile', blurb: 'Details, photo, age and the weight chart.', icon: <UserIcon /> },
    { view: 'health_log', label: 'Health Log', blurb: 'Medications, vaccinations, vet visits and meals.', icon: <ClipboardIcon /> },
    { view: 'reminders', label: 'Reminders', blurb: 'What is due, overdue and coming up.', icon: <ClockIcon /> },
  ] },
  { name: 'Health', tile: 'bg-coral-100 text-coral-700', items: [
    { view: 'checker', label: 'Symptom Checker', blurb: 'Describe what you see and get a triage level, with emergency checks.', icon: <StethoscopeIcon /> },
    { view: 'wound_scanner', label: 'Skin Scanner', blurb: 'Photo check for common skin conditions, run on this device.', icon: <FirstAidIcon /> },
    { view: 'chatbot', label: 'Vet Assistant', blurb: 'Ask about diet, grooming, training and toxic foods.', icon: <ChatBubbleIcon /> },
  ] },
  { name: 'Care', tile: 'bg-indigo-100 text-indigo-700', items: [
    { view: 'nutrition', label: 'Nutrition', blurb: 'Daily calories and portions from weight and life stage.', icon: <NutritionIcon /> },
    { view: 'grooming', label: 'Grooming', blurb: 'Brushing, bathing, nails and ears for this coat type.', icon: <GroomingIcon /> },
  ] },
  { name: 'Safety', tile: 'bg-amber-100 text-amber-700', items: [
    { view: 'vet_finder', label: 'Vet Finder', blurb: 'Map search for nearby vets and your saved clinic.', icon: <VetIcon /> },
    { view: 'lost_found', label: 'Lost & Found', blurb: 'Printable lost-pet poster and a found-pet checklist.', icon: <SearchIcon /> },
  ] },
  { name: 'Learn', tile: 'bg-violet-100 text-violet-700', items: [
    { view: 'library', label: 'Pet Library', blurb: 'Care profiles for 66 species and breeds.', icon: <BookOpenIcon /> },
  ] },
  { name: 'Insights', tile: 'bg-sky-100 text-sky-700', items: [
    { view: 'data', label: 'Data & Model', blurb: 'Model accuracy, your saved labels and export.', icon: <ChartIcon /> },
  ] },
];

const TABS: { label: string; view: ShellView; icon: React.ReactElement<{ className?: string }>; covers: ShellView[] }[] = [
  { label: 'Home', view: 'dashboard', icon: <HomeIcon />, covers: ['dashboard'] },
  { label: 'Scan', view: 'wound_scanner', icon: <FirstAidIcon />, covers: ['wound_scanner'] },
  { label: 'Health', view: 'checker', icon: <StethoscopeIcon />, covers: ['checker', 'chatbot'] },
  { label: 'Care', view: 'nutrition', icon: <NutritionIcon />, covers: ['nutrition', 'grooming'] },
];

const THEME_KEY = 'petguide.theme';
export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  }, [dark]);
  return [dark, () => setDark(d => !d)] as const;
}

export const PetAvatar: React.FC<{ pet: Pet; size?: string }> = ({ pet, size = 'w-10 h-10 text-base' }) => pet.photo ? (
  <img src={pet.photo} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
) : (
  <div className={`${size} shrink-0 rounded-full bg-gradient-to-br from-coral-400 to-indigo-600 text-white font-bold grid place-items-center`} aria-hidden="true">
    {pet.name.trim().charAt(0).toUpperCase() || '?'}
  </div>
);

const iconButton = 'relative w-11 h-11 grid place-items-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors';

const LEVEL_DOT: Record<Alert['level'], string> = { urgent: 'bg-red-500', warning: 'bg-amber-500', info: 'bg-sky-500' };

/** One alert row: used by the bell, the dashboard's Today card and the reminders screen. */
export const AlertRow: React.FC<{ alert: Alert; petName?: string; onOpen?: (v: FeatureView) => void; onResolve?: (a: Alert) => void }> = ({ alert: a, petName, onOpen, onResolve }) => {
  const kind = a.id.split(':')[0];
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className={`mt-1.5 w-2.5 h-2.5 shrink-0 rounded-full ${LEVEL_DOT[a.level]}`} aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-900">{a.title}</p>
        <p className="text-sm text-slate-500 mt-0.5">{petName ? `${petName}: ` : ''}{a.detail}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(kind === 'med' || kind === 'rem') && onResolve && (
            <button onClick={() => onResolve(a)} className="h-9 px-3 rounded-lg text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 inline-flex items-center gap-1.5">
              <CheckIcon className="w-4 h-4" />{kind === 'med' ? 'Mark given' : 'Mark done'}
            </button>
          )}
          {a.phone && <a href={`tel:${a.phone.replace(/[^\d+]/g, '')}`} className="h-9 px-3 rounded-lg text-sm font-semibold bg-red-600 text-white hover:bg-red-700 inline-flex items-center gap-1.5"><PhoneOutlineIcon className="w-4 h-4" />Call vet</a>}
          {a.action && onOpen && (
            <button onClick={() => onOpen(a.action!)} className="h-9 px-3 rounded-lg text-sm font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200">
              {{ vet_finder: 'Find a vet', reminders: 'Reminders', health_log: 'Health log', pet_profile: 'Log weight' }[a.action]}
            </button>
          )}
        </div>
      </div>
    </li>
  );
};

const Bell: React.FC<{ alerts: Alert[]; pets: Pet[]; align: string; onOpen: (v: FeatureView) => void; onResolve: (a: Alert) => void }> = ({ alerts, pets, align, onOpen, onResolve }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const count = alerts.length;
  const nameOf = (id: string) => (pets.length > 1 ? pets.find(p => p.id === id)?.name : undefined);
  return (
    <div className="relative" ref={ref}>
      <button className={iconButton} onClick={() => setOpen(o => !o)} aria-label={count ? `${count} alerts` : 'Alerts'} aria-expanded={open} aria-haspopup="dialog">
        <BellIcon className="w-5 h-5" />
        {count > 0 && <span key={count} className={`absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10px] font-bold grid place-items-center animate-pop-in ${alerts.some(a => a.level === 'urgent') ? 'bg-red-600' : 'bg-coral-600'}`}>{count}</span>}
      </button>
      {open && (
        <div className={`absolute ${align} z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl bg-surface shadow-lift border border-slate-200 animate-pop-in origin-top`} role="dialog" aria-label="Alerts">
          <div className="p-4 max-h-[60vh] overflow-y-auto">
            {count === 0 ? (
              <>
                <p className="font-semibold text-slate-800">You're all caught up</p>
                <p className="text-sm text-slate-500 mt-1">Medication, vaccination, weight and reminder alerts will appear here.</p>
              </>
            ) : (
              <ul className="divide-y divide-slate-200">
                {alerts.map(a => <AlertRow key={a.id} alert={a} petName={nameOf(a.petId)} onOpen={v => { setOpen(false); onOpen(v); }} onResolve={onResolve} />)}
              </ul>
            )}
          </div>
          <p className="px-4 py-3 border-t border-slate-200 text-xs text-slate-500">Alerts are checked every minute while PetGuide is open. It can't notify you when the app is closed.</p>
        </div>
      )}
    </div>
  );
};

/** Current pet with a menu to switch, edit or add. */
const PetSwitcher: React.FC<{ pet: Pet; pets: Pet[]; onSelect: (id: string) => void; onEdit: () => void; onNew: () => void }> = ({ pet, pets, onSelect, onEdit, onNew }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const item = 'w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl text-left text-sm hover:bg-slate-100';
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={`Current pet: ${pet.name}. Switch pet`}
        className="w-full flex items-center gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3 text-left hover:border-slate-300 transition-colors">
        <PetAvatar pet={pet} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-slate-900 truncate">{pet.name}</span>
          <span className="block text-xs text-slate-500 truncate">{pet.breed}</span>
        </span>
        <ChevronUpDownIcon className="w-5 h-5 text-slate-400" />
      </button>
      {open && (
        <div role="menu" className="absolute left-0 right-0 z-50 mt-2 rounded-2xl bg-surface shadow-lift border border-slate-200 p-1.5 animate-pop-in origin-top">
          {pets.map(p => (
            <button key={p.id} role="menuitemradio" aria-checked={p.id === pet.id} onClick={() => { onSelect(p.id); setOpen(false); }} className={item}>
              <PetAvatar pet={p} size="w-8 h-8 text-sm" />
              <span className="flex-1 min-w-0 truncate font-medium text-slate-800">{p.name}</span>
              {p.id === pet.id && <CheckIcon className="w-4 h-4 text-indigo-600" />}
            </button>
          ))}
          <div className="my-1 border-t border-slate-200" />
          <button role="menuitem" onClick={() => { setOpen(false); onEdit(); }} className={item}><UserIcon className="w-5 h-5 text-slate-500" />Edit {pet.name}'s profile</button>
          <button role="menuitem" onClick={() => { setOpen(false); onNew(); }} className={item}><PlusIcon className="w-5 h-5 text-slate-500" />Add a pet</button>
        </div>
      )}
    </div>
  );
};

/** Shown while the database opens (usually a few milliseconds). */
export const ShellSkeleton: React.FC = () => (
  <div className="min-h-screen bg-canvas" aria-busy="true" aria-label="Loading">
    <div className="hidden lg:block fixed inset-y-0 left-0 w-64 border-r border-slate-200 bg-surface p-5 space-y-4">
      <Skeleton className="h-9 w-32" /><Skeleton className="h-16 w-full" />
      {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-9 w-full" />)}
    </div>
    <div className="lg:pl-64 max-w-6xl mx-auto px-4 sm:px-8 py-10 space-y-6">
      <Skeleton className="h-44 w-full rounded-[28px]" />
      <div className="grid lg:grid-cols-2 gap-4"><Skeleton className="h-36" /><Skeleton className="h-36" /></div>
    </div>
  </div>
);

interface ShellProps {
  view: ShellView;
  pet: Pet | null;
  pets: Pet[];
  onSelectPet: (id: string) => void;
  navigate: (v: ShellView) => void;
  onNewPet: () => void;
  alerts: Alert[];
  onResolve: (a: Alert) => void;
  children: React.ReactNode;
}

export const Shell: React.FC<ShellProps> = ({ view, pet, pets, onSelectPet, navigate, onNewPet, alerts, onResolve, children }) => {
  const urgent = alerts.filter(a => a.level === 'urgent');
  const [dark, toggleDark] = useTheme();
  // 'closing' keeps the sheet mounted for its exit animation.
  const [sheet, setSheet] = useState<'closed' | 'open' | 'closing'>('closed');
  const moreOpen = sheet === 'open';
  const setMoreOpen = (open: boolean) => {
    if (open) return setSheet('open');
    setSheet(s => (s === 'open' ? 'closing' : s));
    setTimeout(() => setSheet(s => (s === 'closing' ? 'closed' : s)), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180);
  };
  useEffect(() => {
    if (!moreOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [moreOpen]);
  const go = (v: ShellView) => { setMoreOpen(false); navigate(v); };

  const navLink = (v: ShellView, label: string, icon: React.ReactElement<{ className?: string }>) => {
    const active = view === v;
    return (
      <button
        key={v}
        onClick={() => go(v)}
        aria-current={active ? 'page' : undefined}
        className={`w-full flex items-center gap-3 px-3 h-10 rounded-xl text-sm font-medium transition-colors ${active ? 'bg-indigo-600 text-white shadow-soft' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
      >
        {React.cloneElement(icon, { className: 'w-5 h-5 shrink-0' })}
        {label}
      </button>
    );
  };

  const themeButton = (
    <button className={iconButton} onClick={toggleDark} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
      {dark ? <SunIcon className="w-5 h-5" /> : <MoonIcon className="w-5 h-5" />}
    </button>
  );

  const brand = (
    <button onClick={() => go('dashboard')} className="flex items-center gap-2.5 rounded-xl" aria-label="PetGuide home">
      <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white grid place-items-center"><PawPrintIcon className="w-5 h-5" /></span>
      <span className="text-lg font-extrabold tracking-tight text-slate-900">PetGuide</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-canvas">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-64 flex-col gap-6 border-r border-slate-200 bg-surface/80 backdrop-blur px-4 py-5 z-30">
        <div className="flex items-center justify-between">
          {brand}
          <Bell alerts={alerts} pets={pets} align="left-0" onOpen={go} onResolve={onResolve} />
        </div>
        {pet && <PetSwitcher pet={pet} pets={pets} onSelect={onSelectPet} onEdit={() => go('pet_profile')} onNew={onNewPet} />}
        <nav className="flex-1 overflow-y-auto space-y-4 -mx-1 px-1" aria-label="Main">
          {navLink('dashboard', 'Home', <HomeIcon />)}
          {NAV.map(g => (
            <div key={g.name}>
              <p className="px-3 mb-1 text-xs font-semibold text-slate-500">{g.name}</p>
              <div className="space-y-0.5">{g.items.map(i => navLink(i.view, i.label, i.icon))}</div>
            </div>
          ))}
        </nav>
        <div className="flex items-center justify-between border-t border-slate-200 pt-4">
          <p className="text-xs text-slate-500">Runs offline on this device</p>
          {themeButton}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-16 bg-canvas/85 backdrop-blur border-b border-slate-200">
        {brand}
        <div className="flex items-center">
          {themeButton}
          <Bell alerts={alerts} pets={pets} align="right-0" onOpen={go} onResolve={onResolve} />
        </div>
      </header>

      <div className="lg:pl-64 pb-24 lg:pb-0">
        {urgent.map(a => (
          <div key={a.id} role="alert" className="light-scope bg-red-600 text-white px-4 sm:px-8 py-3 flex flex-wrap items-center gap-3">
            <p className="flex-1 min-w-[14rem] text-sm"><strong className="font-bold">{a.title}.</strong> {a.detail}</p>
            {a.phone && <a href={`tel:${a.phone.replace(/[^\d+]/g, '')}`} className="h-10 px-4 rounded-xl bg-white text-red-700 font-semibold text-sm inline-flex items-center gap-2"><PhoneOutlineIcon className="w-4 h-4" />Call {a.phone}</a>}
            <button onClick={() => go('vet_finder')} className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 font-semibold text-sm">Find an emergency vet</button>
          </div>
        ))}
        <div key={view} className="animate-page">{children}</div>
      </div>

      {/* Mobile tab bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/90 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom)]" aria-label="Main">
        <div className="grid grid-cols-5">
          {TABS.map(t => {
            const active = t.covers.includes(view);
            return (
              <button key={t.label} onClick={() => go(t.view)} aria-current={active ? 'page' : undefined}
                className={`h-16 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${active ? 'text-indigo-600' : 'text-slate-500'}`}>
                <span className={`px-4 py-1 rounded-full transition-colors ${active ? 'bg-indigo-100' : ''}`}>{React.cloneElement(t.icon, { className: 'w-5 h-5' })}</span>
                {t.label}
              </button>
            );
          })}
          <button onClick={() => setMoreOpen(true)} aria-expanded={moreOpen}
            className={`h-16 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${!TABS.some(t => t.covers.includes(view)) ? 'text-indigo-600' : 'text-slate-500'}`}>
            <span className={`px-4 py-1 rounded-full ${!TABS.some(t => t.covers.includes(view)) ? 'bg-indigo-100' : ''}`}><GridIcon className="w-5 h-5" /></span>
            More
          </button>
        </div>
      </nav>

      {sheet !== 'closed' && (
        <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="All features">
          <button className={`absolute inset-0 bg-slate-950/40 backdrop-blur-sm ${sheet === 'closing' ? 'animate-fade-out' : 'animate-fade-in'}`} onClick={() => setMoreOpen(false)} aria-label="Close" />
          <div className={`absolute bottom-0 inset-x-0 rounded-t-3xl bg-surface p-5 pb-8 shadow-lift ${sheet === 'closing' ? 'animate-sink' : 'animate-rise'} max-h-[80vh] overflow-y-auto`}>
            <div className="flex items-center justify-between mb-3">
              <p className="font-bold text-slate-900">All features</p>
              <button className={iconButton} onClick={() => setMoreOpen(false)} aria-label="Close"><CloseIcon className="w-5 h-5" /></button>
            </div>
            {pet && <div className="mb-4"><PetSwitcher pet={pet} pets={pets} onSelect={onSelectPet} onEdit={() => go('pet_profile')} onNew={() => { setMoreOpen(false); onNewPet(); }} /></div>}
            <div className="space-y-4">
              {NAV.map(g => (
                <div key={g.name}>
                  <p className="px-3 mb-1.5 text-xs font-semibold text-slate-400">{g.name}</p>
                  <div className="space-y-1">{g.items.map(i => navLink(i.view, i.label, i.icon))}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
