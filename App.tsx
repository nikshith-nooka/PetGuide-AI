import React, { useState } from 'react';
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
import { addHistory, load, save } from './lib/store';

type View = 'welcome' | 'analyzer' | 'analysisResult' | 'dashboard' | FeatureView;

const App: React.FC = () => {
  // The profile persists in localStorage, so a returning user lands on their dashboard.
  const [pet, setPet] = useState<Pet | null>(() => load<Pet | null>('pet', null));
  const [analysisDetails, setAnalysisDetails] = useState<PetAnalysisDetails | null>(() => load<PetAnalysisDetails | null>('details', null));
  const [view, setView] = useState<View>(() => (pet ? 'dashboard' : 'welcome'));

  const handleAnalysisComplete = (details: PetAnalysisDetails) => {
    setAnalysisDetails(details);
    setView('analysisResult');
  };

  const handleProfileCreation = (petName: string) => {
    if (!analysisDetails) return;
    const newPet: Pet = {
      name: petName,
      age: analysisDetails.estimatedAgeSpan,
      breed: analysisDetails.breed,
      species: analysisDetails.species ?? 'other',
    };
    setPet(newPet);
    save('pet', newPet);
    save('details', analysisDetails);
    addHistory('Profile', `${newPet.name} the ${newPet.breed}`);
    setView('dashboard');
  };

  const handleStartOver = () => {
    setPet(null);
    setAnalysisDetails(null);
    save('pet', null);
    save('details', null);
    setView('analyzer');
  };

  const toDashboard = () => setView('dashboard');

  const renderContent = () => {
    if (view === 'welcome') return <Welcome onGetStarted={() => setView('analyzer')} />;
    if (view === 'analyzer') return <PetAnalyzer onAnalysisComplete={handleAnalysisComplete} onBack={() => setView('welcome')} />;
    if (view === 'analysisResult' && analysisDetails) return <AnalysisResultDisplay analysis={analysisDetails} onConfirm={handleProfileCreation} />;
    if (view === 'library') return <PetLibrary onBack={pet ? toDashboard : () => setView('welcome')} />;
    if (view === 'data') return <DataAndModel onBack={toDashboard} />;
    if (!pet) return <Welcome onGetStarted={() => setView('analyzer')} />;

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
        return <WoundScanner pet={pet} onBack={toDashboard} onSelectFeature={setView} />;
      default:
        return <Dashboard pet={pet} onSelectFeature={setView} onStartOver={handleStartOver} />;
    }
  };

  return (
    <div className={`min-h-screen ${view !== 'welcome' && view !== 'analyzer' ? 'bg-gray-50' : ''} text-slate-800 font-sans transition-colors duration-500`}>
      {renderContent()}
    </div>
  );
};

export default App;
