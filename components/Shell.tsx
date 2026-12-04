import React, { useEffect, useRef, useState } from 'react';
import { Pet, FeatureView } from '../types';
import { PawPrintIcon } from './icons/PawPrintIcon';
import { StethoscopeIcon, ChatBubbleIcon, NutritionIcon, VetIcon, GroomingIcon, SearchIcon, FirstAidIcon, BookOpenIcon } from './icons/FeatureIcons';
import { HomeIcon, BellIcon, MoonIcon, SunIcon, ChartIcon, GridIcon, PlusIcon } from './icons/ShellIcons';
import { CloseIcon } from './icons/ActionIcons';

export type ShellView = 'dashboard' | FeatureView;

export interface NavItem { view: FeatureView; label: string; blurb: string; icon: React.ReactElement<{ className?: string }> }
export interface NavGroup { name: string; tile: string; items: NavItem[] }

// Grouped by what the owner is trying to do; the dashboard and sidebar share this list.
export const NAV: NavGroup[] = [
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

export const PetAvatar: React.FC<{ pet: Pet; size?: string }> = ({ pet, size = 'w-10 h-10 text-base' }) => (
  <div className={`${size} shrink-0 rounded-full bg-gradient-to-br from-coral-400 to-indigo-600 text-white font-bold grid place-items-center`} aria-hidden="true">
    {pet.name.trim().charAt(0).toUpperCase() || '?'}
  </div>
);

const iconButton = 'relative w-11 h-11 grid place-items-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors';

const Bell: React.FC<{ count: number; align: string }> = ({ count, align }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button className={iconButton} onClick={() => setOpen(o => !o)} aria-label={count ? `${count} alerts` : 'Alerts'} aria-expanded={open}>
        <BellIcon className="w-5 h-5" />
        {count > 0 && <span className="absolute top-2 right-2 min-w-4 h-4 px-1 rounded-full bg-coral-500 text-white text-[10px] font-bold grid place-items-center">{count}</span>}
      </button>
      {open && (
        <div className={`absolute ${align} z-50 mt-2 w-72 rounded-2xl bg-surface shadow-lift border border-slate-200 p-4 animate-rise`} role="dialog" aria-label="Alerts">
          <p className="font-semibold text-slate-800">You're all caught up</p>
          <p className="text-sm text-slate-500 mt-1">Medication, vaccination and weight alerts will appear here.</p>
        </div>
      )}
    </div>
  );
};

interface ShellProps {
  view: ShellView;
  pet: Pet | null;
  navigate: (v: ShellView) => void;
  onNewPet: () => void;
  alertCount?: number;
  children: React.ReactNode;
}

export const Shell: React.FC<ShellProps> = ({ view, pet, navigate, onNewPet, alertCount = 0, children }) => {
  const [dark, toggleDark] = useTheme();
  const [moreOpen, setMoreOpen] = useState(false);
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
          <Bell count={alertCount} align="left-0" />
        </div>
        {pet && (
          <div className="flex items-center gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3">
            <PetAvatar pet={pet} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-900 truncate">{pet.name}</p>
              <p className="text-xs text-slate-500 truncate">{pet.breed}</p>
            </div>
            <button onClick={onNewPet} className="w-9 h-9 grid place-items-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800" aria-label="Add a new pet" title="Add a new pet">
              <PlusIcon className="w-4 h-4" />
            </button>
          </div>
        )}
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
          <Bell count={alertCount} align="right-0" />
        </div>
      </header>

      <div className="lg:pl-64 pb-24 lg:pb-0">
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

      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="All features">
          <button className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm animate-fade-in" onClick={() => setMoreOpen(false)} aria-label="Close" />
          <div className="absolute bottom-0 inset-x-0 rounded-t-3xl bg-surface p-5 pb-8 shadow-lift animate-rise max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <p className="font-bold text-slate-900">All features</p>
              <button className={iconButton} onClick={() => setMoreOpen(false)} aria-label="Close"><CloseIcon className="w-5 h-5" /></button>
            </div>
            {pet && (
              <button onClick={() => { setMoreOpen(false); onNewPet(); }} className="w-full flex items-center gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3 mb-4 text-left">
                <PetAvatar pet={pet} />
                <span className="flex-1 min-w-0"><span className="block font-semibold text-slate-900 truncate">{pet.name}</span><span className="block text-xs text-slate-500">Tap to add a new pet</span></span>
                <PlusIcon className="w-5 h-5 text-slate-500" />
              </button>
            )}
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
