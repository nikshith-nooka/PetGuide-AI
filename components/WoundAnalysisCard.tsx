import React from 'react';
import { WoundAnalysisResult, UrgencyLevel, FeatureView } from '../types';
import { LightBulbIcon, EyeIcon } from './icons/InfoIcons';
import { VetIcon, ChatBubbleIcon, StethoscopeIcon } from './icons/FeatureIcons';
import { URGENCY } from './ui';

interface WoundAnalysisCardProps {
  analysis: WoundAnalysisResult;
  onSelectFeature: (view: FeatureView) => void;
}

export const WoundAnalysisCard: React.FC<WoundAnalysisCardProps> = ({ analysis, onSelectFeature }) => {
  const u = URGENCY[analysis.urgencyLevel] ?? URGENCY[UrgencyLevel.HomeCare];
  const next: { view: FeatureView; label: string; icon: React.ReactElement<{ className?: string }>; primary?: boolean }[] = [
    { view: 'vet_finder', label: 'Find a vet', icon: <VetIcon />, primary: analysis.urgencyLevel !== UrgencyLevel.HomeCare },
    { view: 'chatbot', label: 'Ask the assistant', icon: <ChatBubbleIcon /> },
    { view: 'checker', label: 'Check symptoms', icon: <StethoscopeIcon /> },
  ];
  return (
    <div className="rounded-3xl border border-slate-200 bg-surface shadow-soft overflow-hidden text-sm">
      <div className="p-5 space-y-5">
        <section className="flex gap-3">
          <LightBulbIcon className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold text-slate-900 mb-1">Care at home</h4>
            <p className="text-slate-600 whitespace-pre-wrap leading-relaxed">{analysis.careRecommendations}</p>
          </div>
        </section>
        <section className={`flex gap-3 p-4 rounded-2xl border ${u.panel}`}>
          <EyeIcon className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold text-slate-900 mb-1">Watch for</h4>
            <ul className="space-y-1 text-slate-700">{analysis.thingsToWatchFor.map((item, i) => <li key={i}>{item}</li>)}</ul>
          </div>
        </section>
        <div className="grid sm:grid-cols-3 gap-2">
          {next.map(n => (
            <button key={n.view} onClick={() => onSelectFeature(n.view)}
              className={`h-11 rounded-xl font-semibold flex items-center justify-center gap-2 transition ${n.primary ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
              {React.cloneElement(n.icon, { className: 'w-4 h-4' })}{n.label}
            </button>
          ))}
        </div>
      </div>
      <p className="px-5 py-3 text-xs text-slate-500 bg-slate-50 border-t border-slate-200">{analysis.disclaimer}</p>
    </div>
  );
};
