import React from 'react';
import { AnalysisResult, UrgencyLevel } from '../types';
import { LightBulbIcon, DocumentTextIcon } from './icons/InfoIcons';
import { URGENCY, UrgencyChip } from './ui';

const TITLES: Record<UrgencyLevel, string> = {
  [UrgencyLevel.HomeCare]: 'Home care should be enough for now',
  [UrgencyLevel.VetVisitSoon]: 'Book a vet visit in the next day or two',
  [UrgencyLevel.Emergency]: 'Go to a vet now',
};

export const AnalysisCard: React.FC<{ analysis: AnalysisResult }> = ({ analysis }) => {
  const u = URGENCY[analysis.urgencyLevel] ?? URGENCY[UrgencyLevel.HomeCare];
  return (
    <div className="w-full rounded-3xl border border-slate-200 bg-surface overflow-hidden text-sm animate-rise">
      <div className={`p-5 border-b ${u.panel}`}>
        <UrgencyChip level={analysis.urgencyLevel} />
        <h3 className="mt-3 text-lg font-bold text-slate-900">{TITLES[analysis.urgencyLevel]}</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {analysis.possibleIssues.map((issue, i) => (
            <span key={i} className="px-3 py-1 rounded-full bg-surface/80 border border-slate-200 text-slate-700">{issue}</span>
          ))}
        </div>
      </div>
      <div className="p-5 space-y-5 text-slate-700">
        <section className="flex gap-3">
          <LightBulbIcon className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold text-slate-900 mb-1">What to do</h4>
            <p className="text-slate-600 whitespace-pre-wrap leading-relaxed">{analysis.recommendations}</p>
          </div>
        </section>
        <section className="flex gap-3">
          <DocumentTextIcon className="h-5 w-5 text-slate-500 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold text-slate-900 mb-1">Why</h4>
            <p className="text-slate-600 whitespace-pre-wrap leading-relaxed">{analysis.detailedExplanation}</p>
          </div>
        </section>
      </div>
      <p className="px-5 py-3 text-xs text-slate-500 bg-slate-50 border-t border-slate-200">{analysis.disclaimer}</p>
    </div>
  );
};
