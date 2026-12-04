import React, { useCallback, useEffect, useState } from 'react';
import { Pet, PetAnalysisDetails, FeatureView } from './types';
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
import { Shell } from './components/Shell';
import { addHistory, load, save } from './lib/store';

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
};
const TITLES: Record<View, string> = {
  welcome: '', analyzer: 'Create Profile', analysisResult: 'Profile Ready', dashboard: 'Dashboard',
  checker: 'Symptom Checker', wound_scanner: 'Skin & Rash Scanner', chatbot: 'Vet Info Assistant',
  nutrition: 'Nutrition Planner', vet_finder: 'Nearby Vet Finder', grooming: 'Grooming Guides',
  lost_found: 'Lost & Found', library: 'Pet Library', data: 'Data & Model',
};
const NO_PET_NEEDED: View[] = ['welcome', 'analyzer', 'analysisResult', 'library', 'data'];

const viewFromPath = (path: string): View | null =>
  (Object.keys(PATHS) as View[]).find(v => PATHS[v] === (path.replace(/\/+$/, '') || '/')) ?? null;

// Where a requested view actually lands, given what exists.
const resolve = (v: View | null, hasPet: boolean, hasPending: boolean): View => {
  if (!v) return hasPet ? 'dashboard' : 'welcome';
  if (v === 'analysisResult' && !hasPending) return 'analyzer';
  if (!hasPet && !NO_PET_NEEDED.includes(v)) return 'analyzer';
  return v;
};

const App: React.FC = () => {
  const [pet, setPet] = useState<Pet | null>(() => load<Pet | null>('pet', null));
  // The breed analysis waiting for a name; not persisted, so a refresh on /profile-result goes back to /create-profile.
  const [pending, setPending] = useState<PetAnalysisDetails | null>(null);
  const [view, setView] = useState<View>(() => {
    const v = resolve(viewFromPath(location.pathname), !!pet, false);
    if (PATHS[v] !== location.pathname) history.replaceState(null, '', PATHS[v]);
    return v;
  });

  const navigate = useCallback((to: View, opts: { replace?: boolean; hasPet?: boolean; hasPending?: boolean } = {}) => {
    const v = resolve(to, opts.hasPet ?? !!pet, opts.hasPending ?? !!pending);
    if (PATHS[v] !== location.pathname) {
      history[opts.replace ? 'replaceState' : 'pushState'](null, '', PATHS[v]);
      window.scrollTo(0, 0);
    }
    setView(v);
  }, [pet, pending]);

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
    document.title = TITLES[view] ? `${TITLES[view]} · PetGuide AI` : 'PetGuide AI';
  }, [view]);

  const handleAnalysisComplete = (details: PetAnalysisDetails) => {
    setPending(details);
    navigate('analysisResult', { hasPending: true });
  };

  const handleProfileCreation = (petName: string) => {
    if (!pending) return;
    const newPet: Pet = {
      name: petName,
      age: pending.estimatedAgeSpan,
      breed: pending.breed,
      species: pending.species ?? 'other',
    };
    setPet(newPet);
    save('pet', newPet);
    save('details', pending);
    setPending(null);
    addHistory('Profile', `${newPet.name} the ${newPet.breed}`);
    navigate('dashboard', { hasPet: true, replace: true });
  };

  const handleStartOver = () => {
    setPet(null);
    save('pet', null);
    save('details', null);
    navigate('analyzer', { hasPet: false });
  };

  const toDashboard = () => navigate('dashboard');
  const getStarted = () => navigate(pet ? 'dashboard' : 'analyzer');

  const renderContent = () => {
    if (view === 'welcome') return <Welcome onGetStarted={getStarted} />;
    if (view === 'analyzer') return <PetAnalyzer onAnalysisComplete={handleAnalysisComplete} onBack={() => navigate('welcome')} />;
    if (view === 'analysisResult' && pending) return <AnalysisResultDisplay analysis={pending} onConfirm={handleProfileCreation} />;
    if (view === 'library') return <PetLibrary onBack={pet ? toDashboard : () => navigate('welcome')} />;
    if (view === 'data') return <DataAndModel onBack={toDashboard} />;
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
      default:
        return <Dashboard pet={pet} onSelectFeature={navigate} onBreedScan={() => navigate('analyzer')} />;
    }
  };

  if (view === 'welcome' || view === 'analyzer' || view === 'analysisResult') {
    return <div className="min-h-screen text-slate-800">{renderContent()}</div>;
  }
  return (
    <Shell view={view} pet={pet} navigate={navigate} onNewPet={handleStartOver}>
      {renderContent()}
    </Shell>
  );
};

export default App;
