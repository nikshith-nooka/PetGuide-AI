import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Welcome } from './components/Welcome';
import { Dashboard } from './components/Dashboard';
import { Shell, ShellSkeleton, PageSkeleton } from './components/Shell';
import { useToast } from './components/ui';
import { create, db, getSetting, migrateFromLocalStorage, setSetting, update, useDatabase } from './lib/db';
import { computeAlerts, nextDue, upcomingReminders, type Alert } from './lib/alerts';
import { isAppPath, resolveView, urlOf, viewFromPath, type View } from './lib/routes';
import { NotFound } from './components/NotFound';
import { GUEST, GUEST_DB, clearSession, getAccount, getSession, setSession, type AccountRec, type Session } from './lib/accounts';

// Home is in the first download; every other screen is its own chunk, fetched on first visit. The screens that run the
// image models also pull in onnxruntime-web, which stays out of the first download.
const named = <M extends Record<K, React.ComponentType<any>>, K extends keyof M>(load: () => Promise<M>, name: K) => lazy(() => load().then(m => ({ default: m[name] })));
const Auth = named(() => import('./components/Auth'), 'Auth');
const SymptomChecker = named(() => import('./components/SymptomChecker'), 'SymptomChecker');
const VirtualVetChatbot = named(() => import('./components/VirtualVetChatbot'), 'VirtualVetChatbot');
const NutritionPlanner = named(() => import('./components/NutritionPlanner'), 'NutritionPlanner');
const NearbyVetFinder = named(() => import('./components/NearbyVetFinder'), 'NearbyVetFinder');
const GroomingGuides = named(() => import('./components/GroomingGuides'), 'GroomingGuides');
const LostAndFound = named(() => import('./components/LostAndFound'), 'LostAndFound');
const PetLibrary = named(() => import('./components/PetLibrary'), 'PetLibrary');
const PetProfile = named(() => import('./components/PetProfile'), 'PetProfile');
const HealthLog = named(() => import('./components/HealthLog'), 'HealthLog');
const Reminders = named(() => import('./components/Reminders'), 'Reminders');
const Settings = named(() => import('./components/Settings'), 'Settings');
const Notifications = named(() => import('./components/Notifications'), 'Notifications');
const CarePlanScreen = named(() => import('./components/CarePlan'), 'CarePlanScreen');
const WoundScanner = named(() => import('./components/WoundScanner'), 'WoundScanner');
const BreedExplorer = named(() => import('./components/BreedExplorer'), 'BreedExplorer');
const CareGuides = named(() => import('./components/CareGuides'), 'CareGuides');
const DataAndModel = named(() => import('./components/DataAndModel'), 'DataAndModel');
const Onboarding = named(() => import('./components/Onboarding'), 'Onboarding');

const TITLES: Record<View, string> = {
  onboarding: 'Add your pet', dashboard: 'Home',
  checker: 'Symptom checker', wound_scanner: 'Skin scanner', chatbot: 'Vet assistant',
  nutrition: 'Nutrition', vet_finder: 'Vets and appointments', grooming: 'Grooming',
  lost_found: 'Lost and found', library: 'Pet library', data: 'Data and models',
  pet_profile: 'Pet profile', health_log: 'Health records', reminders: 'Reminders',
  settings: 'Settings', notifications: 'Notifications', care_plan: 'Care plan',
  breeds: 'Breed explorer', guides: 'Care guides',
};

const MINUTE = 60_000;

/** Signed in (or guest): the whole app, on this account's own database. */
const PetApp: React.FC<{ account: AccountRec | null; onLogout: () => void; onAccountChange: () => void }> = ({ account, onLogout, onAccountChange }) => {
  const toast = useToast();
  // Guest mode is the pre-accounts database, so the old localStorage data is copied into it once.
  const [migrated, setMigrated] = useState(!!account);
  useEffect(() => {
    if (account) return;
    migrateFromLocalStorage(localStorage).catch(e => console.error('Migration failed; old data left in place', e)).finally(() => setMigrated(true));
  }, [account]);

  const pets = useLiveQuery(() => (migrated ? db.pets.orderBy('name').toArray() : undefined), [migrated]);
  const currentId = useLiveQuery(() => getSetting<string>('currentPetId'), []);
  const loaded = migrated && pets !== undefined;
  const pet = pets?.find(p => p.id === currentId) ?? pets?.[0] ?? null;

  const [view, setView] = useState<View | null>(null);
  // Set when a screen has just saved a pet: the live query can lag a render behind, and the guard must not
  // bounce the user to onboarding in that gap.
  const expectingPet = useRef(false);

  const navigate = useCallback((to: View, opts: { replace?: boolean; hasPet?: boolean } = {}) => {
    if (opts.hasPet && !pet) expectingPet.current = true;
    const v = resolveView(to, opts.hasPet ?? !!pet);
    if (urlOf(v) !== location.pathname) {
      history[opts.replace ? 'replaceState' : 'pushState'](null, '', urlOf(v));
      window.scrollTo(0, 0);
    }
    setView(v);
  }, [pet]);

  // First route once the database has loaded; re-check the guard whenever the pet goes away (deleted, data wiped).
  useEffect(() => {
    if (!loaded) return;
    if (pet) expectingPet.current = false;
    else if (expectingPet.current) return;
    const v = resolveView(view ?? viewFromPath(location.pathname), !!pet);
    if (v !== view || urlOf(v) !== location.pathname) {
      if (urlOf(v) !== location.pathname) history.replaceState(null, '', urlOf(v));
      setView(v);
    }
  }, [loaded, pet, view]);

  useEffect(() => {
    const onPop = () => {
      const v = resolveView(viewFromPath(location.pathname), !!pet);
      if (urlOf(v) !== location.pathname) history.replaceState(null, '', urlOf(v));
      setView(v);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [pet]);

  useEffect(() => {
    document.title = view ? `${TITLES[view]} · PetGuide` : 'PetGuide';
  }, [view]);

  // ---------- alerts: recomputed on every data change and once a minute ----------
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), MINUTE);
    return () => clearInterval(t);
  }, []);
  const alertData = useLiveQuery(async () => {
    if (!migrated) return undefined;
    const [pets, weights, medications, vaccinations, reminders, symptomChecks, skinScans, vets] = await Promise.all([
      db.pets.toArray(), db.t('weights').toArray(), db.t('medications').toArray(), db.t('vaccinations').toArray(),
      db.t('reminders').filter(r => !r.done).toArray(), db.t('symptomChecks').toArray(), db.t('skinScans').toArray(), db.t('vets').toArray(),
    ]);
    return { pets, weights, medications, vaccinations, reminders, symptomChecks, skinScans, vets };
  }, [migrated]);
  // Snoozed alerts (Notifications): alert id -> ISO time it comes back. Reminders are snoozed by moving their due time instead.
  const snoozed = useLiveQuery(() => (migrated ? getSetting<Record<string, string>>('snoozed') : undefined), [migrated]);
  const alerts = useMemo(() => (alertData ? computeAlerts(alertData, now).filter(a => a.level === 'urgent' || !(snoozed?.[a.id] && snoozed[a.id] > now.toISOString())) : []), [alertData, now, snoozed]);
  const upcoming = useMemo(() => (alertData ? upcomingReminders(alertData.reminders, alertData.pets, now) : []), [alertData, now]);
  const petAlerts = useMemo(() => alerts.filter(a => a.petId === pet?.id), [alerts, pet]);

  // New alerts pop a toast; a system notification too when the tab is in the background and permission was given.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!alertData) return;
    if (!seen.current) {
      seen.current = new Set(alerts.map(a => a.id));
      const important = alerts.filter(a => a.level !== 'info');
      if (important.length) toast({
        title: important.length === 1 ? important[0].title : `${important.length} things need attention`,
        detail: important.length === 1 ? important[0].detail : 'Open notifications for details.',
        tone: important.some(a => a.level === 'urgent') ? 'urgent' : 'warning',
      });
      return;
    }
    for (const a of alerts) {
      if (seen.current.has(a.id)) continue;
      seen.current.add(a.id);
      if (a.id.startsWith('wnone:')) continue; // a weigh-in nudge isn't worth interrupting for; it stays in the list
      toast({ title: a.title, detail: a.detail, tone: a.level === 'urgent' ? 'urgent' : a.level === 'warning' ? 'warning' : 'default' });
      if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        try { new Notification(a.title, { body: a.detail, tag: a.id, icon: `${import.meta.env.BASE_URL}icon.svg` }); } catch { /* some browsers only allow notifications from a service worker */ }
      }
    }
  }, [alerts, alertData, toast]);

  // Quick actions on an alert: mark a dose given or a reminder done (a repeating reminder gets its next occurrence).
  const resolveAlert = useCallback(async (a: Alert) => {
    const [kind, id] = a.id.split(':');
    try {
      if (kind === 'med') await update('medications', id, { lastGivenAt: new Date().toISOString() });
      if (kind === 'rem') {
        const r = await db.t('reminders').get(id);
        if (r) {
          await update('reminders', id, { done: true });
          const next = nextDue(r.dueAt, r.repeat);
          if (next) await create('reminders', { petId: r.petId, title: r.title, type: r.type, dueAt: next, repeat: r.repeat, done: false });
        }
      }
      toast({ title: kind === 'med' ? 'Marked as given' : 'Marked as done', tone: 'success' });
    } catch (e) {
      toast({ title: 'Could not update', detail: (e as Error).message, tone: 'warning' });
    }
  }, [toast]);

  const snoozeAlert = useCallback(async (a: Alert, until: Date) => {
    const [kind, id] = a.id.split(':');
    try {
      if (kind === 'rem') await update('reminders', id, { dueAt: until.toISOString() });
      else {
        const cur = (await getSetting<Record<string, string>>('snoozed')) ?? {};
        const live = Object.fromEntries(Object.entries(cur).filter(([, t]) => t > new Date().toISOString())); // drop expired entries
        await setSetting('snoozed', { ...live, [a.id]: until.toISOString() });
      }
      toast({ title: 'Snoozed', detail: `Back ${until.toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}.`, tone: 'success' });
    } catch (e) {
      toast({ title: 'Could not snooze', detail: (e as Error).message, tone: 'warning' });
    }
  }, [toast]);

  const selectPet = (id: string) => { setSetting('currentPetId', id); };
  const toDashboard = () => navigate('dashboard');

  if (!loaded || !view) return <ShellSkeleton />;

  if (view === 'onboarding') {
    return (
      <Suspense fallback={<ShellSkeleton />}>
        <Onboarding first={!pet} onDone={() => navigate('dashboard', { hasPet: true, replace: true })} onCancel={pet ? toDashboard : undefined} />
      </Suspense>
    );
  }

  const renderContent = () => {
    if (view === 'library') return <PetLibrary onBack={toDashboard} />;
    if (view === 'data') return <DataAndModel onBack={toDashboard} />;
    if (view === 'pet_profile') return <PetProfile pet={pet} pets={pets ?? []} now={now} navigate={(v: View) => navigate(v, { hasPet: true })} onSelectPet={selectPet} />;
    if (view === 'settings') return <Settings account={account} onLogout={onLogout} onAccountChange={onAccountChange} navigate={navigate} />;
    if (view === 'notifications') return <Notifications alerts={alerts} upcoming={upcoming} now={now} pets={pets ?? []} onResolve={resolveAlert} onSnooze={snoozeAlert} navigate={navigate} />;
    if (view === 'breeds') return <BreedExplorer pet={pet} onBack={toDashboard} />;
    if (view === 'guides') return <CareGuides pet={pet} now={now} onOpen={v => navigate(v)} onBack={toDashboard} />;
    if (!pet) return null; // the guard is moving us to onboarding

    switch (view) {
      case 'checker': return <SymptomChecker pet={pet} onBack={toDashboard} />;
      case 'chatbot': return <VirtualVetChatbot pet={pet} onBack={toDashboard} />;
      case 'nutrition': return <NutritionPlanner pet={pet} onBack={toDashboard} />;
      case 'vet_finder': return <NearbyVetFinder pet={pet} onBack={toDashboard} />;
      case 'grooming': return <GroomingGuides pet={pet} onBack={toDashboard} />;
      case 'lost_found': return <LostAndFound pet={pet} onBack={toDashboard} />;
      case 'wound_scanner': return <WoundScanner pet={pet} onBack={toDashboard} onSelectFeature={navigate} />;
      case 'health_log': return <HealthLog pet={pet} now={now} />;
      case 'reminders': return <Reminders pet={pet} now={now} alerts={petAlerts} onResolve={resolveAlert} />;
      case 'care_plan': return <CarePlanScreen pet={pet} now={now} onOpen={navigate} />;
      default:
        return <Dashboard pet={pet} pets={pets ?? []} now={now} alerts={petAlerts} onResolve={resolveAlert} onSelectFeature={navigate} onSelectPet={selectPet} onAddPet={() => navigate('onboarding')} />;
    }
  };

  return (
    <Shell view={view} pet={pet} pets={pets ?? []} onSelectPet={selectPet} navigate={navigate} onNewPet={() => navigate('onboarding')}
      alerts={alerts} onResolve={resolveAlert} account={account} onLogout={onLogout}>
      <Suspense fallback={<PageSkeleton />}>{renderContent()}</Suspense>
    </Shell>
  );
};

/** The intro plays first; then sign in, sign up or continue as a guest. Each account opens its own database. */
const App: React.FC = () => {
  const [session, setSess] = useState<Session | null>(() => getSession(localStorage));
  const [stage, setStage] = useState<'intro' | 'auth'>('intro');
  const [opened, setOpened] = useState<{ session: Session; account: AccountRec | null; dbName: string } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!session) { setOpened(null); return; }
    let live = true;
    (async () => {
      const account = session === GUEST ? null : (await getAccount(session)) ?? null;
      if (session !== GUEST && !account) { clearSession(localStorage); if (live) setSess(null); return; } // account was deleted
      const dbName = account?.dbName ?? GUEST_DB;
      useDatabase(dbName);
      if (live) setOpened({ session, account, dbName });
    })();
    return () => { live = false; };
  }, [session, version]);

  const signIn = (s: Session) => { setSession(localStorage, s); setSess(s); };
  const logOut = () => { clearSession(localStorage); setSess(null); setStage('auth'); history.replaceState(null, '', import.meta.env.BASE_URL); };

  if (!isAppPath(location.pathname)) return <NotFound />;
  if (!session) {
    return stage === 'intro'
      ? <div className="min-h-screen text-slate-800"><Welcome onGetStarted={() => setStage('auth')} /></div>
      : <Suspense fallback={<ShellSkeleton />}><Auth onSignedIn={signIn} /></Suspense>;
  }
  if (!opened || opened.session !== session) return <ShellSkeleton />;
  return <PetApp key={opened.dbName} account={opened.account} onLogout={logOut} onAccountChange={() => setVersion(n => n + 1)} />;
};

export default App;
