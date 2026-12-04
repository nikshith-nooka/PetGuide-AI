// Small shared UI pieces used across screens.
import React from 'react';
import { UrgencyLevel, Prediction } from '../types';
import { BackIcon } from './icons/ActionIcons';
import { ShieldCheckIcon, ExclamationCircleIcon, ShieldAlertIcon } from './icons/InfoIcons';

type Icon = React.ReactElement<{ className?: string }>;

export const PageHeader: React.FC<{ icon: Icon; tile?: string; title: string; subtitle?: React.ReactNode; onBack?: () => void; actions?: React.ReactNode }> =
  ({ icon, tile = 'bg-indigo-100 text-indigo-700', title, subtitle, onBack, actions }) => (
    <header className="flex items-start gap-4 mb-6">
      <span className={`w-12 h-12 shrink-0 rounded-2xl grid place-items-center ${tile}`}>{React.cloneElement(icon, { className: 'w-6 h-6' })}</span>
      <div className="flex-1 min-w-0">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {actions}
      {onBack && (
        <button onClick={onBack} className="lg:hidden h-11 px-3 -mr-2 flex items-center gap-1.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100" aria-label="Back to dashboard">
          <BackIcon className="w-4 h-4" /> Home
        </button>
      )}
    </header>
  );

export const ModelBadge: React.FC<{ children?: React.ReactNode }> = ({ children = 'On-device model' }) => (
  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-700">
    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" aria-hidden="true" />
    {children}
  </span>
);

export const ConfidenceRing: React.FC<{ value: number; size?: number; tone?: string; label?: string }> = ({ value, size = 96, tone = 'text-indigo-500', label }) => {
  const r = 40, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label ?? 'Confidence'} ${Math.round(value * 100)}%`}>
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" stroke="currentColor" className="text-slate-200" />
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" stroke="currentColor" strokeLinecap="round"
          className={`${tone} ring-draw`} strokeDasharray={c} style={{ strokeDashoffset: c * (1 - value) }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-xl font-extrabold text-slate-900">{Math.round(value * 100)}%</span>
    </div>
  );
};

/** Labelled top-k bars; the first bar is highlighted unless `muted`. */
export const ConfidenceBars: React.FC<{ predictions: Prediction[]; labelOf?: (l: string) => string; muted?: boolean }> = ({ predictions, labelOf = l => l, muted }) => (
  <ul className="space-y-2.5">
    {predictions.map((p, i) => (
      <li key={p.label}>
        <div className="flex justify-between text-sm mb-1">
          <span className={`font-medium ${i === 0 && !muted ? 'text-slate-900' : 'text-slate-600'}`}>{labelOf(p.label)}</span>
          <span className="tabular-nums text-slate-500">{Math.round(p.prob * 100)}%</span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div className={`h-full rounded-full origin-left animate-grow ${i === 0 && !muted ? 'bg-indigo-500' : 'bg-slate-300'}`}
            style={{ width: `${Math.max(2, Math.round(p.prob * 100))}%`, animationDelay: `${i * 80}ms` }} />
        </div>
      </li>
    ))}
  </ul>
);

export const URGENCY: Record<UrgencyLevel, { label: string; chip: string; panel: string; ring: string; icon: Icon }> = {
  [UrgencyLevel.HomeCare]: { label: 'Home care', chip: 'bg-green-100 text-green-800 border-green-200', panel: 'bg-green-50 border-green-200', ring: 'text-green-500', icon: <ShieldCheckIcon /> },
  [UrgencyLevel.VetVisitSoon]: { label: 'See a vet soon', chip: 'bg-amber-100 text-amber-800 border-amber-200', panel: 'bg-amber-50 border-amber-200', ring: 'text-amber-500', icon: <ExclamationCircleIcon /> },
  [UrgencyLevel.Emergency]: { label: 'Emergency', chip: 'bg-red-100 text-red-800 border-red-200', panel: 'bg-red-50 border-red-200', ring: 'text-red-500', icon: <ShieldAlertIcon /> },
};

export const UrgencyChip: React.FC<{ level: UrgencyLevel }> = ({ level }) => {
  const u = URGENCY[level] ?? URGENCY[UrgencyLevel.HomeCare];
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-sm font-semibold ${u.chip}`}>
      {React.cloneElement(u.icon, { className: 'w-4 h-4' })}
      {u.label}
    </span>
  );
};

/** Two-part "Yes / Correct it" control used after every prediction. */
export const ConfirmControl: React.FC<{ question: React.ReactNode; onYes: () => void; onCorrect: () => void; correcting?: boolean }> = ({ question, onYes, onCorrect, correcting }) => (
  <div className="flex flex-wrap items-center gap-3">
    <span className="text-sm text-slate-600">{question}</span>
    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1" role="group">
      <button onClick={onYes} className="h-9 px-4 rounded-lg text-sm font-semibold text-slate-700 hover:bg-surface hover:text-green-700 hover:shadow-soft transition">Yes</button>
      <button onClick={onCorrect} aria-pressed={correcting}
        className={`h-9 px-4 rounded-lg text-sm font-semibold transition ${correcting ? 'bg-surface shadow-soft text-indigo-700' : 'text-slate-700 hover:bg-surface hover:shadow-soft'}`}>
        No, correct it
      </button>
    </div>
  </div>
);

export const TypingDots: React.FC = () => (
  <div className="inline-flex items-center gap-1 px-4 py-3 rounded-2xl rounded-bl-md bg-slate-100" role="status" aria-label="Thinking">
    {[0, 1, 2].map(i => <span key={i} className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: `${i * -0.15}s` }} />)}
  </div>
);

export const Chips: React.FC<{ items: string[]; onPick: (s: string) => void }> = ({ items, onPick }) => (
  <div className="flex flex-wrap gap-2">
    {items.map(s => (
      <button key={s} onClick={() => onPick(s)} className="min-h-[2.75rem] px-4 rounded-full border border-slate-200 bg-surface text-sm text-slate-700 hover:border-indigo-300 hover:text-indigo-700 hover:bg-indigo-50 transition">
        {s}
      </button>
    ))}
  </div>
);

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = '', ...rest }) => (
  <div className={`rounded-3xl bg-surface border border-slate-200 shadow-soft ${className}`} {...rest} />
);
