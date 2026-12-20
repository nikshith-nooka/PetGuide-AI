// Settings: theme, notifications, offline downloads, and links to Your data and Data and models.
import React, { useState } from 'react';
import type { View } from '../lib/routes';
import { useTheme, type ThemePref } from './Shell';
import { OfflineSettings } from './Offline';
import { Button, Card, PageHeader } from './ui';
import { SettingsIcon, SunIcon, MoonIcon, ChevronRightIcon, BellIcon } from './icons/ShellIcons';

const Section: React.FC<{ id: string; title: string; children: React.ReactNode }> = ({ id, title, children }) => (
  <Card className="p-5 sm:p-6" role="region" aria-labelledby={id}>
    <h2 id={id} className="font-display text-lg font-semibold text-slate-900 mb-4">{title}</h2>
    {children}
  </Card>
);

const permissionNow = (): NotificationPermission | 'unsupported' => ('Notification' in window ? Notification.permission : 'unsupported');

export const Settings: React.FC<{ navigate: (v: View) => void }> = ({ navigate }) => {
  const [theme, setTheme] = useTheme();
  const [perm, setPerm] = useState(permissionNow);

  const askPermission = async () => {
    try { setPerm(await Notification.requestPermission()); } catch { setPerm(permissionNow()); }
  };

  const themes: { id: ThemePref; label: string; icon?: React.ReactNode }[] = [
    { id: 'light', label: 'Light', icon: <SunIcon className="w-4 h-4" /> },
    { id: 'dark', label: 'Dark', icon: <MoonIcon className="w-4 h-4" /> },
    { id: 'system', label: 'Match device' },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-5">
      <PageHeader icon={<SettingsIcon />} title="Settings" subtitle="There are no accounts: your pets and records are kept in this browser." />

      <Section id="s-look" title="Appearance">
        <div className="inline-flex flex-wrap p-1 rounded-full bg-raised border border-slate-200" role="radiogroup" aria-label="Theme">
          {themes.map(t => (
            <button key={t.id} role="radio" aria-checked={theme === t.id} onClick={() => setTheme(t.id)}
              className={`press h-10 px-4 rounded-full text-sm font-semibold inline-flex items-center gap-2 ${theme === t.id ? 'bg-surface text-slate-900 shadow-lift' : 'text-slate-600 hover:text-slate-900'}`}>
              {t.icon}{t.label}
            </button>
          ))}
        </div>
      </Section>

      <Section id="s-notify" title="Notifications">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 shrink-0 rounded-full bg-peach-100 text-peach-700 grid place-items-center"><BellIcon className="w-5 h-5" /></span>
          <div className="flex-1 text-sm text-slate-600">
            <p>Reminders, medicine doses and vaccinations always appear in the app. With permission, PetGuide also sends a system notification when one comes due while PetGuide is open in another tab.</p>
            <p className="mt-1">It can't notify you when the browser is closed, so keep the reminder somewhere else too for anything critical.</p>
            <p className="mt-3 font-semibold text-slate-900" role="status">
              {{ granted: 'System notifications are on.', denied: 'System notifications are blocked. Allow them in your browser\'s site settings to turn them on.', default: 'System notifications are off.', unsupported: 'This browser doesn\'t support system notifications. In-app alerts still work.' }[perm]}
            </p>
            {perm === 'default' && <Button className="mt-3" onClick={askPermission}>Turn on notifications</Button>}
          </div>
        </div>
      </Section>

      <Section id="s-offline" title="Offline and storage">
        <OfflineSettings />
      </Section>

      <Section id="s-data" title="Your data">
        <button onClick={() => navigate('your_data')} className="press w-full flex items-center gap-3 rounded-2xl bg-raised hover:bg-slate-100 px-4 py-3 text-left">
          <span className="flex-1"><span className="block font-semibold text-slate-900">Your data</span><span className="block text-sm text-slate-600">What's kept in this browser: download a backup, restore one, or delete everything.</span></span>
          <ChevronRightIcon className="w-5 h-5 text-slate-500" />
        </button>
      </Section>

      <Section id="s-about" title="About">
        <button onClick={() => navigate('data')} className="press w-full flex items-center gap-3 rounded-2xl bg-raised hover:bg-slate-100 px-4 py-3 text-left">
          <span className="flex-1"><span className="block font-semibold text-slate-900">Data and models</span><span className="block text-sm text-slate-600">How accurate each on-device model is, and the labels you've saved.</span></span>
          <ChevronRightIcon className="w-5 h-5 text-slate-500" />
        </button>
        <p className="mt-4 text-xs text-slate-500">PetGuide gives general information and can't diagnose. If your pet is unwell, injured or you're worried, contact a vet. In an emergency, call your nearest emergency vet straight away.</p>
      </Section>

    </div>
  );
};
