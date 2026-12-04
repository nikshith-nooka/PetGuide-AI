import React, { useState } from 'react';
import { PetAnalysisDetails } from '../types';

interface AnalysisResultDisplayProps {
  analysis: PetAnalysisDetails;
  onConfirm: (petName: string) => void;
}

const Row: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div>
    <strong className="font-semibold text-slate-700">{title}:</strong>
    <div className="text-slate-600">{children}</div>
  </div>
);

export const AnalysisResultDisplay: React.FC<AnalysisResultDisplayProps> = ({ analysis, onConfirm }) => {
  const [petName, setPetName] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (petName.trim()) onConfirm(petName.trim());
  };

  return (
    <div className="w-full min-h-screen p-4 sm:p-6 lg:p-8 flex items-center justify-center animate-fade-in">
      <div className="w-full max-w-2xl mx-auto bg-surface rounded-2xl shadow-lg p-6 sm:p-8 border">
        <div className="text-center mb-6">
          <h2 className="text-3xl font-bold text-slate-800">Profile Ready</h2>
          <p className="text-slate-600 mt-2">Here's what we know about the <span className="font-semibold text-indigo-600">{analysis.breed}</span>.</p>
        </div>

        <div className="bg-slate-50 rounded-lg p-4 mb-6 border border-slate-200 space-y-4">
          <Row title="Typical Lifespan">{analysis.estimatedAgeSpan}</Row>
          {analysis.notes && <Row title="Temperament">{analysis.notes}</Row>}
          {analysis.idealLivingConditions && <Row title="Ideal Living Conditions">{analysis.idealLivingConditions}</Row>}
          {analysis.commonEatingHabits && <Row title="Common Eating Habits">{analysis.commonEatingHabits}</Row>}
          {analysis.suggestedFoodItems.length > 0 && (
            <Row title="Suggested Food Items"><ul className="list-disc list-inside mt-1">{analysis.suggestedFoodItems.map((item, i) => <li key={i}>{item}</li>)}</ul></Row>
          )}
          {analysis.possibleDiseases.length > 0 && (
            <Row title="Breed Health Predispositions"><ul className="list-disc list-inside mt-1">{analysis.possibleDiseases.map((item, i) => <li key={i}>{item}</li>)}</ul></Row>
          )}
          <p className="text-xs text-slate-400">Typical breed information from a built-in reference, not a diagnosis of your pet.</p>
        </div>

        <form onSubmit={handleSubmit}>
          <p className="text-lg font-semibold text-slate-700 text-center mb-4">Finally, what's your pet's name?</p>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={petName}
              onChange={e => setPetName(e.target.value)}
              required
              className="flex-grow block w-full px-4 py-3 bg-surface border border-slate-300 rounded-md shadow-sm placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 sm:text-base"
              placeholder="e.g., Buddy"
            />
            <button
              type="submit"
              disabled={!petName.trim()}
              className="w-full sm:w-auto flex-shrink-0 py-3 px-8 border border-transparent rounded-md shadow-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:bg-indigo-500/50 disabled:cursor-not-allowed transition-colors"
            >
              Save & Continue
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
