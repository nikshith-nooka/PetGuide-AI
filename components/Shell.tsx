import React, { useEffect, useRef, useState } from 'react';
import { Pet, FeatureView } from '../types';
import { snoozeOptions, type Alert } from '../lib/alerts';
import { TABS, tabOf } from '../lib/routes';
import type { AccountRec } from '../lib/accounts';
import { Skeleton } from './ui';
import { ExclamationCircleIcon } from './icons/InfoIcons';
import { PawPrintIcon } from './icons/PawPrintIcon';
import { StethoscopeIcon, ChatBubbleIcon, NutritionIcon, VetIcon, GroomingIcon, SearchIcon, FirstAidIcon, BookOpenIcon } from './icons/FeatureIcons';
import { HomeIcon, BellIcon, ChartIcon, GridIcon, PlusIcon, ClipboardIcon, ClockIcon, UserIcon, CheckIcon, ChevronUpDownIcon, PhoneOutlineIcon, SettingsIcon, LogoutIcon, HeartIcon } from './icons/ShellIcons';
import { CloseIcon } from './icons/ActionIcons';
import { UpdatePrompt } from './Offline';

export type ShellView = 'dashboard' | 'onboarding' | FeatureView;
type Icon = React.ReactElement<{ className?: string }>;

export interface NavItem { view: FeatureView; label: string; blurb: string; icon: Icon }
export interface NavGroup { name: string; items: NavItem[] }

// Grouped by what the owner is trying to do; the sidebar, the "More" sheet and the dashboard share this list.
export const NAV: NavGroup[] = [
  { name: 'Your pet', items: [
    { view: 'pet_profile', label: 'Pet profile', blurb: 'Details, photo, breed facts and the weight chart.', icon: <UserIcon /> },
    { view: 'health_log', label: 'Health records', blurb: 'Medicines, vaccinations, vet visits and meals.', icon: <ClipboardIcon /> },
    { view: 'care_plan', label: 'Care plan', blurb: 'Routines that fit your pet, with the reasons, and what PetGuide knows.', icon: <CheckIcon /> },
    { view: 'reminders', label: 'Reminders', blurb: 'Feeding, medicine and care reminders.', icon: <ClockIcon /> },
    { view: 'vet_finder', label: 'Vets and appointments', blurb: 'Your saved vets, upcoming appointments and a map search.', icon: <VetIcon /> },
  ] },
  { name: 'Health checks', items: [
    { view: 'checker', label: 'Symptom checker', blurb: 'Describe what you see and get a triage level, with emergency checks.', icon: <StethoscopeIcon /> },
    { view: 'wound_scanner', label: 'Skin scanner', blurb: 'A first look at a skin problem from one photo, on this device.', icon: <FirstAidIcon /> },
    { view: 'chatbot', label: 'Vet assistant', blurb: 'Answers from built-in care notes on diet, grooming and training.', icon: <ChatBubbleIcon /> },
  ] },
  { name: 'Everyday care', items: [
    { view: 'nutrition', label: 'Nutrition', blurb: 'Daily calories and portions from weight and life stage.', icon: <NutritionIcon /> },
    { view: 'grooming', label: 'Grooming', blurb: 'Brushing, bathing, nails and ears for this coat type.', icon: <GroomingIcon /> },
    { view: 'guides', label: 'Care guides', blurb: 'Every built-in care note by topic: feeding, parasites, behaviour, first aid.', icon: <ClipboardIcon /> },
    { view: 'breeds', label: 'Breed explorer', blurb: 'Browse, filter and compare breeds, and find breeds like yours.', icon: <SearchIcon /> },
    { view: 'library', label: 'Pet library', blurb: 'Care profiles for 66 species and breeds.', icon: <BookOpenIcon /> },
    { view: 'lost_found', label: 'Lost and found', blurb: 'A printable lost-pet poster and a found-pet checklist.', icon: <SearchIcon /> },
  ] },
  { name: 'About PetGuide', items: [
    { view: 'data', label: 'Data and models', blurb: 'How accurate each model is, and the labels you saved.', icon: <ChartIcon /> },
  ] },
];

const TAB_ICON: Record<(typeof TABS)[number]['label'], Icon> = { Home: <HomeIcon />, Records: <ClipboardIcon />, Health: <HeartIcon />, Care: <NutritionIcon /> };

// Theme: 'light', 'dark' or follow the system (no key). index.html applies it before first paint.
const THEME_KEY = 'petguide.theme';
export type ThemePref = 'light' | 'dark' | 'system';
const systemDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(() => (localStorage.getItem(THEME_KEY) as ThemePref | null) ?? 'system');
  useEffect(() => {
    const apply = () => {
      const dark = document.documentElement.classList.toggle('dark', pref === 'dark' || (pref === 'system' && systemDark()));
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#111317' : '#F7F7F5');
    };
    apply();
    if (pref === 'system') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, pref);
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [pref]);
  return [pref, setPref] as const;
}

export const PetAvatar: React.FC<{ pet: Pick<Pet, 'name' | 'photo'>; size?: string }> = ({ pet, size = 'w-10 h-10 text-base' }) => pet.photo ? (
  <img src={pet.photo} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
) : (
  <div className={`${size} shrink-0 rounded-full bg-peach-200 text-peach-700 font-display font-bold grid place-items-center`} aria-hidden="true">
    {pet.name.trim().charAt(0).toUpperCase() || '?'}
  </div>
);

const LEVEL_DOT: Record<Alert['level'], string> = { urgent: 'bg-red-500', warning: 'bg-amber-500', info: 'bg-brand-400' };

/** One alert row: used by the notifications centre, the dashboard and the reminders screen. */
export const AlertRow: React.FC<{ alert: Alert; petName?: string; onOpen?: (v: FeatureView) => void; onResolve?: (a: Alert) => void; onSnooze?: (a: Alert, until: Date) => void }> = ({ alert: a, petName, onOpen, onResolve, onSnooze }) => {
  const kind = a.id.split(':')[0];
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className={`mt-1.5 w-2.5 h-2.5 shrink-0 rounded-full ${LEVEL_DOT[a.level]}`} aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-900">{a.title}</p>
        <p className="text-sm text-slate-600 mt-0.5">{petName ? `${petName}: ` : ''}{a.detail}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(kind === 'med' || kind === 'rem') && onResolve && (
            <button onClick={() => onResolve(a)} className="press h-9 px-3.5 rounded-full text-sm font-semibold bg-brand-600 text-white hover:bg-brand-500 inline-flex items-center gap-1.5">
              <CheckIcon className="w-4 h-4" />{kind === 'med' ? 'Mark given' : 'Mark done'}
            </button>
          )}
          {onSnooze && a.level !== 'urgent' && snoozeOptions(new Date()).map(o => (
            <button key={o.label} onClick={() => onSnooze(a, o.until)} aria-label={`Snooze ${a.title} until ${o.spoken}`}
              className="press h-9 px-3.5 rounded-full text-sm font-semibold bg-raised border border-slate-200 text-slate-700 hover:bg-slate-200">
              {o.label}
            </button>
          ))}
          {a.phone && <a href={`tel:${a.phone.replace(/[^\d+]/g, '')}`} className="press h-9 px-3.5 rounded-full text-sm font-semibold bg-red-600 text-white hover:bg-red-700 inline-flex items-center gap-1.5"><PhoneOutlineIcon className="w-4 h-4" />Call vet</a>}
          {a.action && onOpen && (
            <button onClick={() => onOpen(a.action!)} className="press h-9 px-3.5 rounded-full text-sm font-semibold bg-raised border border-slate-200 text-slate-700 hover:bg-slate-200">
              {{ vet_finder: 'Find a vet', reminders: 'Reminders', health_log: 'Health records', pet_profile: 'Log weight' }[a.action]}
            </button>
          )}
        </div>
      </div>
    </li>
  );
};

/** Closes a popover on an outside click or Escape. */
function useDismiss(open: boolean, setOpen: (v: boolean) => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open, setOpen]);
  return ref;
}

/** Current pet with a menu to switch, edit or add. */
const PetSwitcher: React.FC<{ pet: Pet; pets: Pet[]; onSelect: (id: string) => void; onEdit: () => void; onNew: () => void; compact?: boolean }> = ({ pet, pets, onSelect, onEdit, onNew, compact }) => {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, setOpen);
  const item = 'w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl text-left text-sm hover:bg-raised';
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
        className={`press flex items-center gap-3 text-left ${compact ? 'rounded-full pr-2' : 'w-full rounded-2xl bg-surface border border-slate-200 p-2.5 hover:border-slate-300'}`}>
        <span aria-hidden="true"><PetAvatar pet={pet} size={compact ? 'w-9 h-9 text-sm' : 'w-10 h-10 text-base'} /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-slate-900 truncate max-w-[10rem]">{pet.name}<span className="sr-only">, current pet. Switch pet</span></span>
          {!compact && <span className="block text-xs text-slate-500 truncate">{pet.breed}</span>}
        </span>
        <ChevronUpDownIcon className="w-4 h-4 text-slate-500" />
      </button>
      {open && (
        <div role="menu" className={`absolute z-50 mt-2 rounded-2xl bg-surface shadow-lift border border-slate-200 p-1.5 animate-pop-in origin-top-left ${compact ? 'left-0 w-64' : 'left-0 right-0'}`}>
          <p className="px-3 pt-1.5 pb-1 text-xs font-semibold text-slate-500">Your pets</p>
          {pets.map(p => (
            <button key={p.id} role="menuitemradio" aria-checked={p.id === pet.id} onClick={() => { onSelect(p.id); setOpen(false); }} className={item}>
              <PetAvatar pet={p} size="w-8 h-8 text-sm" />
              <span className="flex-1 min-w-0 truncate font-medium text-slate-800">{p.name}</span>
              {p.id === pet.id && <CheckIcon className="w-4 h-4 text-brand-600" />}
            </button>
          ))}
          <div className="my-1 border-t border-slate-200" />
          <button role="menuitem" onClick={() => { setOpen(false); onEdit(); }} className={item}><UserIcon className="w-5 h-5 text-slate-500" />{pet.name}'s profile</button>
          <button role="menuitem" onClick={() => { setOpen(false); onNew(); }} className={item}><PlusIcon className="w-5 h-5 text-slate-500" />Add a pet</button>
        </div>
      )}
    </div>
  );
};

/** Shown while the database opens (usually a few milliseconds). */
export const ShellSkeleton: React.FC = () => (
  <div className="min-h-screen bg-canvas" aria-busy="true" aria-label="Loading">
    <div className="hidden lg:block fixed inset-y-0 left-0 w-72 border-r border-slate-200 p-5 space-y-4">
      <Skeleton className="h-9 w-32" /><Skeleton className="h-16 w-full" />
      {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-9 w-full" />)}
    </div>
    <div className="lg:pl-72"><PageSkeleton /></div>
  </div>
);

/** A screen's content while its code loads. */
export const PageSkeleton: React.FC = () => (
  <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6" aria-busy="true" aria-label="Loading">
    <Skeleton className="h-10 w-64" />
    <Skeleton className="h-48 w-full rounded-2xl" />
    <div className="grid lg:grid-cols-2 gap-4"><Skeleton className="h-36" /><Skeleton className="h-36" /></div>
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
  account: AccountRec | null;
  onLogout: () => void;
  children: React.ReactNode;
}

export const Shell: React.FC<ShellProps> = ({ view, pet, pets, onSelectPet, navigate, onNewPet, alerts, account, onLogout, children }) => {
  const urgent = alerts.filter(a => a.level === 'urgent');
  // 'closing' keeps the sheet mounted for its exit animation.
  const [sheet, setSheet] = useState<'closed' | 'open' | 'closing'>('closed');
  const moreOpen = sheet === 'open';
  const setMoreOpen = (open: boolean) => {
    if (open) return setSheet('open');
    setSheet(s => (s === 'open' ? 'closing' : s));
    setTimeout(() => setSheet(s => (s === 'closing' ? 'closed' : s)), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160);
  };
  useEffect(() => {
    if (!moreOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [moreOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (v: ShellView) => { setMoreOpen(false); navigate(v); };
  const count = alerts.length;

  const navLink = (v: ShellView, label: string, icon: Icon, badge?: number) => {
    const active = view === v;
    return (
      <button key={v} onClick={() => go(v)} aria-current={active ? 'page' : undefined}
        className={`press w-full flex items-center gap-3 px-3 h-10 rounded-xl text-[0.9375rem] font-medium ${active ? 'bg-surface text-slate-900 shadow-lift' : 'text-slate-600 hover:bg-raised hover:text-slate-900'}`}>
        <span className={active ? 'text-peach-600' : ''}>{React.cloneElement(icon, { className: 'w-5 h-5 shrink-0' })}</span>
        <span className="flex-1 text-left">{label}</span>
        {!!badge && <span className={`min-w-[1.375rem] h-[1.375rem] px-1.5 rounded-full text-[11px] font-bold grid place-items-center text-white ${urgent.length ? 'bg-red-600' : 'bg-peach-600'}`}>{badge}</span>}
      </button>
    );
  };

  const brand = (
    <button onClick={() => go('dashboard')} className="flex items-center gap-2.5 rounded-xl" aria-label="PetGuide home">
      <span className="w-9 h-9 rounded-full bg-peach-400 text-white grid place-items-center"><PawPrintIcon className="w-5 h-5" /></span>
      <span className="font-display text-xl font-bold tracking-[-0.02em] text-slate-900">PetGuide</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-canvas">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-72 flex-col gap-5 border-r border-slate-200 bg-canvas px-4 py-5 z-30">
        <div className="px-1">{brand}</div>
        {pet && <PetSwitcher pet={pet} pets={pets} onSelect={onSelectPet} onEdit={() => go('pet_profile')} onNew={onNewPet} />}
        <nav className="flex-1 overflow-y-auto space-y-5 -mx-1 px-1" aria-label="Main">
          <div className="space-y-0.5">
            {navLink('dashboard', 'Home', <HomeIcon />)}
            {navLink('notifications', 'Notifications', <BellIcon />, count)}
          </div>
          {NAV.map(g => (
            <div key={g.name}>
              <p className="px-3 mb-1 text-xs font-semibold text-slate-500">{g.name}</p>
              <div className="space-y-0.5">{g.items.map(i => navLink(i.view, i.label, i.icon))}</div>
            </div>
          ))}
        </nav>
        <div className="border-t border-slate-200 pt-3 space-y-0.5">
          {navLink('settings', account ? account.name : 'Settings', <SettingsIcon />)}
        </div>
      </aside>

      {/* Mobile and tablet top bar */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-3 px-4 h-16 bg-canvas/90 backdrop-blur-md border-b border-slate-200/70">
        {pet ? <PetSwitcher compact pet={pet} pets={pets} onSelect={onSelectPet} onEdit={() => go('pet_profile')} onNew={onNewPet} /> : brand}
        <button onClick={() => go('notifications')} aria-label={count ? `Notifications, ${count} need attention` : 'Notifications'}
          className="press relative w-11 h-11 grid place-items-center rounded-full text-slate-700 hover:bg-raised">
          <BellIcon className="w-6 h-6" />
          {count > 0 && <span className={`absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10px] font-bold grid place-items-center ${urgent.length ? 'bg-red-600' : 'bg-peach-600'}`}>{count}</span>}
        </button>
      </header>

      <div className="lg:pl-72 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <UpdatePrompt />
        {urgent.map(a => (
          <div key={a.id} role="alert" className="theme-light bg-red-700 text-white px-4 sm:px-8 py-3 flex flex-wrap items-center gap-3">
            <ExclamationCircleIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
            <p className="flex-1 min-w-[14rem] text-sm"><strong className="font-bold">{a.title}.</strong> {a.detail}</p>
            {a.phone && <a href={`tel:${a.phone.replace(/[^\d+]/g, '')}`} className="press h-10 px-4 rounded-full bg-white text-red-700 font-semibold text-sm inline-flex items-center gap-2"><PhoneOutlineIcon className="w-4 h-4" />Call {a.phone}</a>}
            <button onClick={() => go('vet_finder')} className="press h-10 px-4 rounded-full bg-white/15 hover:bg-white/25 font-semibold text-sm">Find an emergency vet</button>
          </div>
        ))}
        <main key={view} className="animate-page">{children}</main>
      </div>

      {/* Mobile and tablet tab bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]" aria-label="Main">
        <div className="grid grid-cols-5 max-w-xl mx-auto">
          {TABS.map(t => {
            const active = tabOf(view) === t.label;
            return (
              <button key={t.label} onClick={() => go(t.view)} aria-current={active ? 'page' : undefined}
                className={`press h-[4.25rem] flex flex-col items-center justify-center gap-1 text-xs font-semibold ${active ? 'text-slate-900' : 'text-slate-500'}`}>
                <span className={`w-14 h-8 grid place-items-center rounded-full transition-colors ${active ? 'bg-peach-100 text-peach-700' : ''}`}>{React.cloneElement(TAB_ICON[t.label], { className: 'w-6 h-6' })}</span>
                {t.label}
              </button>
            );
          })}
          {(() => {
            const active = tabOf(view) === 'More';
            return (
              <button onClick={() => setMoreOpen(true)} aria-expanded={moreOpen} aria-haspopup="dialog"
                className={`press h-[4.25rem] flex flex-col items-center justify-center gap-1 text-xs font-semibold ${active ? 'text-slate-900' : 'text-slate-500'}`}>
                <span className={`w-14 h-8 grid place-items-center rounded-full ${active ? 'bg-peach-100 text-peach-700' : ''}`}><GridIcon className="w-6 h-6" /></span>
                More
              </button>
            );
          })()}
        </div>
      </nav>

      {sheet !== 'closed' && (
        <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Everything in PetGuide">
          <button className={`absolute inset-0 bg-slate-950/40 ${sheet === 'closing' ? 'animate-fade-out' : 'animate-fade-in'}`} onClick={() => setMoreOpen(false)} aria-label="Close" />
          <div className={`absolute bottom-0 inset-x-0 rounded-t-3xl bg-surface px-4 pt-3 pb-[max(2rem,env(safe-area-inset-bottom))] shadow-lift ${sheet === 'closing' ? 'animate-sink' : 'animate-sheet-in'} max-h-[85vh] overflow-y-auto`}>
            <span className="block mx-auto mb-3 w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
            <div className="flex items-center justify-between mb-2 px-2">
              <p className="font-display text-xl font-semibold text-slate-900">Everything</p>
              <button className="press w-11 h-11 grid place-items-center rounded-full hover:bg-raised text-slate-600" onClick={() => setMoreOpen(false)} aria-label="Close"><CloseIcon className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4">
              {NAV.map(g => (
                <div key={g.name}>
                  <p className="px-3 mb-1 text-xs font-semibold text-slate-500">{g.name}</p>
                  <div className="space-y-0.5">{g.items.map(i => navLink(i.view, i.label, i.icon))}</div>
                </div>
              ))}
              <div className="border-t border-slate-200 pt-3 space-y-0.5">
                {navLink('settings', 'Settings', <SettingsIcon />)}
                <button onClick={() => { setMoreOpen(false); onLogout(); }} className="press w-full flex items-center gap-3 px-3 h-11 rounded-xl text-[0.9375rem] font-medium text-slate-600 hover:bg-raised hover:text-slate-900">
                  <LogoutIcon className="w-5 h-5" />{account ? 'Log out' : 'Leave guest mode'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
