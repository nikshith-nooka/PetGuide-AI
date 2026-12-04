import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PetAnalysisDetails, FeatureView } from './types';
import { SymptomChecker } from './components/SymptomChecker';
import { Welcome } from './components/Welcome';
import { PetAnalyzer } from './components/PetAnalyzer';
import { AnalysisResultDisplay } from './components/AnalysisResultDisplay';
import { Dashboard } from './components/Dashboard';
import { VirtualVetChatbot } from './components/VirtualVetChatbot';
import { NutritionPlanner } from './components/NutritionPlanner';
import { NearbyVetFinder } from './components/NearbyVetFinder';
import { GroomingGuides } from './components/GroomingGuides';
import { LostAndFound } from './components/LostAndFound';
import { WoundScanner } from './components/WoundScanner';
import { PetLibrary } from './components/PetLibrary';
import { DataAndModel } from './components/DataAndModel';
import { PetProfile } from './components/PetProfile';
import { HealthLog } from './components/HealthLog';
import { Reminders } from './components/Reminders';
import { Shell, ShellSkeleton } from './components/Shell';
import { useToast } from './components/ui';
import { create, db, getSetting, logActivity, migrateFromLocalStorage, setSetting, update } from './lib/db';
import { computeAlerts, nextDue, type Alert } from './lib/alerts';

type View = 'welcome' | 'analyzer' | 'analysisResult' | 'dashboard' | FeatureView;

// One URL per screen, with the plain History API (the app is a flat view switch, no router needed).
const PATHS: Record<View, string> = {
  welcome: '/',
  analyzer: '/create-profile',
  analysisResult: '/profile-result',
  dashboard: '/dashboard',
  checker: '/symptom-checker',
  wound_scanner: '/skin-scanner',
  chatbot: '/vet-assistant',
  nutrition: '/nutrition-planner',
  vet_finder: '/vet-finder',
  grooming: '/grooming-guides',
  lost_found: '/lost-and-found',
  library: '/pet-library',
  data: '/data-and-model',
  pet_profile: '/pet-profile',
  health_log: '/health-log',
  reminders: '/reminders',
};
const TITLES: Record<View, string> = {
  welcome: '', analyzer: 'Create Profile', analysisResult: 'Profile Ready', dashboard: 'Dashboard',
  checker: 'Symptom Checker', wound_scanner: 'Skin & Rash Scanner', chatbot: 'Vet Info Assistant',
  nutrition: 'Nutrition Planner', vet_finder: 'Nearby Vet Finder', grooming: 'Grooming Guides',
  lost_found: 'Lost & Found', library: 'Pet Library', data: 'Data & Model',
  pet_profile: 'Pet Profile', health_log: 'Health Log', reminders: 'Reminders',
};
// pet_profile works without a pet: it's where you add one by hand, load the sample pet or restore a backup.
const NO_PET_NEEDED: View[] = ['welcome', 'analyzer', 'analysisResult', 'library', 'data', 'pet_profile'];

const viewFromPath = (path: string): View | null =>
  (Object.keys(PATHS) as View[]).find(v => PATHS[v] === (path.replace(/\/+$/, '') || '/')) ?? null;

// Where a requested view actually lands, given what exists.
const resolve = (v: View | null, hasPet: boolean, hasPending: boolean): View => {
  if (!v) return hasPet ? 'dashboard' : 'welcome';
  if (v === 'analysisResult' && !hasPending) return 'analyzer';
  if (!hasPet && !NO_PET_NEEDED.includes(v)) return 'analyzer';
  return v;
};

const MINUTE = 60_000;

const App: React.FC = () => {
  const toast = useToast();
  // Copy the old localStorage data into the database once, before anything reads it.
  const [migrated, setMigrated] = useState(false);
  useEffect(() => {
    migrateFromLocalStorage(localStorage).catch(e => console.error('Migration failed; old data left in place', e)).finally(() => setMigrated(true));
  }, []);

  const pets = useLiveQuery(() => (migrated ? db.pets.orderBy('name').toArray() : undefined), [migrated]);
  const currentId = useLiveQuery(() => getSetting<string>('currentPetId'), []);
  const loaded = migrated && pets !== undefined;
  const pet = pets?.find(p => p.id === currentId) ?? pets?.[0] ?? null;

  // The breed analysis waiting for a name; not persisted, so a refresh on /profile-result goes back to /create-profile.
  const [pending, setPending] = useState<PetAnalysisDetails | null>(null);
  const [view, setView] = useState<View | null>(null);

  const navigate = useCallback((to: View, opts: { replace?: boolean; hasPet?: boolean; hasPending?: boolean } = {}) => {
    const v = resolve(to, opts.hasPet ?? !!pet, opts.hasPending ?? !!pending);
    if (PATHS[v] !== location.pathname) {
      history[opts.replace ? 'replaceState' : 'pushState'](null, '', PATHS[v]);
      window.scrollTo(0, 0);
    }
    setView(v);
  }, [pet, pending]);

  // First route once the database has loaded; re-check the guard whenever the pet goes away (deleted, data wiped).
  useEffect(() => {
    if (!loaded) return;
    const v = resolve(view ?? viewFromPath(location.pathname), !!pet, !!pending);
    if (v !== view) {
      if (PATHS[v] !== location.pathname) history.replaceState(null, '', PATHS[v]);
      setView(v);
    }
  }, [loaded, pet, pending, view]);

  useEffect(() => {
    const onPop = () => {
      const v = resolve(viewFromPath(location.pathname), !!pet, !!pending);
      if (PATHS[v] !== location.pathname) history.replaceState(null, '', PATHS[v]);
      setView(v);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [pet, pending]);

  useEffect(() => {
    document.title = view && TITLES[view] ? `${TITLES[view]} · PetGuide AI` : 'PetGuide AI';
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
  const alerts = useMemo(() => (alertData ? computeAlerts(alertData, now) : []), [alertData, now]);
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
        detail: important.length === 1 ? important[0].detail : 'Open the bell for details.',
        tone: important.some(a => a.level === 'urgent') ? 'urgent' : 'warning',
      });
      return;
    }
    for (const a of alerts) {
      if (seen.current.has(a.id)) continue;
      seen.current.add(a.id);
      if (a.id.startsWith('wnone:')) continue; // a weigh-in nudge isn't worth interrupting for; it stays in the bell
      toast({ title: a.title, detail: a.detail, tone: a.level === 'urgent' ? 'urgent' : a.level === 'warning' ? 'warning' : 'default' });
      if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        try { new Notification(a.title, { body: a.detail, tag: a.id, icon: '/icon.svg' }); } catch { /* some browsers only allow notifications from a service worker */ }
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

  const selectPet = (id: string) => { setSetting('currentPetId', id); };

  const handleAnalysisComplete = (details: PetAnalysisDetails) => {
    setPending(details);
    navigate('analysisResult', { hasPending: true });
  };

  const handleProfileCreation = async (petName: string) => {
    if (!pending) return;
    try {
      const rec = await create('pets', {
        name: petName, breed: pending.breed, species: pending.species ?? 'other', lifespan: pending.estimatedAgeSpan,
        allergies: [], conditions: [],
      });
      await setSetting('currentPetId', rec.id);
      await logActivity('Profile', `${rec.name} the ${rec.breed}`, rec.id);
      setPending(null);
      toast({ title: `${rec.name} added`, detail: 'Add a birthday and a weight on the profile for tailored advice.', tone: 'success' });
      navigate('dashboard', { hasPet: true, replace: true });
    } catch (e) {
      toast({ title: 'Could not save the profile', detail: (e as Error).message, tone: 'warning' });
    }
  };

  const toDashboard = () => navigate('dashboard');
  const getStarted = () => navigate(pet ? 'dashboard' : 'analyzer');

  if (!loaded || !view) return <ShellSkeleton />;

  const renderContent = () => {
    if (view === 'welcome') return <Welcome onGetStarted={getStarted} />;
    if (view === 'analyzer') return <PetAnalyzer onAnalysisComplete={handleAnalysisComplete} onBack={() => navigate(pet ? 'dashboard' : 'welcome')} />;
    if (view === 'analysisResult' && pending) return <AnalysisResultDisplay analysis={pending} onConfirm={handleProfileCreation} />;
    if (view === 'library') return <PetLibrary onBack={pet ? toDashboard : () => navigate('welcome')} />;
    if (view === 'data') return <DataAndModel onBack={toDashboard} />;
    if (view === 'pet_profile') return <PetProfile pet={pet} now={now} navigate={navigate} />;
    if (!pet) return <Welcome onGetStarted={getStarted} />;

    switch (view) {
      case 'checker':
        return <SymptomChecker pet={pet} onBack={toDashboard} />;
      case 'chatbot':
        return <VirtualVetChatbot pet={pet} onBack={toDashboard} />;
      case 'nutrition':
        return <NutritionPlanner pet={pet} onBack={toDashboard} />;
      case 'vet_finder':
        return <NearbyVetFinder pet={pet} onBack={toDashboard} />;
      case 'grooming':
        return <GroomingGuides pet={pet} onBack={toDashboard} />;
      case 'lost_found':
        return <LostAndFound pet={pet} onBack={toDashboard} />;
      case 'wound_scanner':
        return <WoundScanner pet={pet} onBack={toDashboard} onSelectFeature={navigate} />;
      case 'health_log':
        return <HealthLog pet={pet} now={now} />;
      case 'reminders':
        return <Reminders pet={pet} now={now} alerts={petAlerts} onResolve={resolveAlert} />;
      default:
        return <Dashboard pet={pet} now={now} alerts={petAlerts} onResolve={resolveAlert} onSelectFeature={navigate} onBreedScan={() => navigate('analyzer')} />;
    }
  };

  if (view === 'welcome' || view === 'analyzer' || view === 'analysisResult') {
    return <div className="min-h-screen text-slate-800">{renderContent()}</div>;
  }
  return (
    <Shell view={view} pet={pet} pets={pets ?? []} onSelectPet={selectPet} navigate={navigate} onNewPet={() => navigate('analyzer')}
      alerts={alerts} onResolve={resolveAlert}>
      {renderContent()}
    </Shell>
  );
};

export default App;
