// The design system's shared pieces: page header, card, button, form field, chips, skeleton, empty state,
// modal / bottom sheet, confirm dialog and toasts. Colours come from the tokens in tailwind.config.js + index.css.
// PageHeader takes onBack for API symmetry, but navigation lives in the shell (sidebar / tab bar), so it isn't rendered.
import React from 'react';
import { UrgencyLevel, Prediction } from '../types';
import { ShieldCheckIcon, ExclamationCircleIcon, ShieldAlertIcon } from './icons/InfoIcons';
import { CloseIcon } from './icons/ActionIcons';

type Icon = React.ReactElement<{ className?: string }>;

export const PageHeader: React.FC<{ icon: Icon; tile?: string; title: string; subtitle?: React.ReactNode; onBack?: () => void; actions?: React.ReactNode }> =
  ({ icon, tile = 'bg-brand-100 text-brand-700', title, subtitle, actions }) => (
    <header className="flex items-start gap-4 mb-6 sm:mb-8">
      <span className={`hidden sm:grid w-12 h-12 shrink-0 rounded-2xl place-items-center ${tile}`}>{React.cloneElement(icon, { className: 'w-6 h-6' })}</span>
      <div className="flex-1 min-w-0">
        <h1 className="font-display text-[1.75rem] leading-tight sm:text-4xl font-bold tracking-[-0.02em] text-slate-900">{title}</h1>
        {subtitle && <p className="text-slate-600 mt-1.5 max-w-2xl">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );

export const ModelBadge: React.FC<{ children?: React.ReactNode }> = ({ children = 'On-device model' }) => (
  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
    <span className="w-1.5 h-1.5 rounded-full bg-brand-500" aria-hidden="true" />
    {children}
  </span>
);

export const ConfidenceRing: React.FC<{ value: number; size?: number; tone?: string; label?: string }> = ({ value, size = 96, tone = 'text-brand-500', label }) => {
  const r = 40, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label ?? 'Confidence'} ${Math.round(value * 100)}%`}>
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" stroke="currentColor" className="text-slate-200" />
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" stroke="currentColor" strokeLinecap="round"
          className={`${tone} ring-draw`} strokeDasharray={c} style={{ strokeDashoffset: c * (1 - value) }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-display text-xl font-bold text-slate-900 tabular-nums">{Math.round(value * 100)}%</span>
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
          <div className={`h-full rounded-full origin-left animate-grow ${i === 0 && !muted ? 'bg-brand-500' : 'bg-slate-300'}`}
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
      <button onClick={onYes} className="press h-9 px-4 rounded-lg text-sm font-semibold text-slate-700 hover:bg-surface hover:text-green-700 hover:shadow-soft transition">Yes</button>
      <button onClick={onCorrect} aria-pressed={correcting}
        className={`h-9 px-4 rounded-lg text-sm font-semibold transition ${correcting ? 'bg-surface shadow-lift text-slate-900' : 'text-slate-700 hover:bg-surface hover:shadow-soft'}`}>
        No, correct it
      </button>
    </div>
  </div>
);

export const TypingDots: React.FC = () => (
  <div className="inline-flex items-center gap-1 px-4 py-3 rounded-2xl rounded-bl-md bg-slate-100" role="status" aria-label="Thinking">
    {[0, 1, 2].map(i => <span key={i} className="w-2 h-2 rounded-full bg-slate-400 animate-pulse" style={{ animationDelay: `${i * -0.15}s` }} />)}
  </div>
);

export const Chips: React.FC<{ items: string[]; onPick: (s: string) => void }> = ({ items, onPick }) => (
  <div className="flex flex-wrap gap-2">
    {items.map(s => (
      <button key={s} onClick={() => onPick(s)} className="press min-h-[2.75rem] px-4 rounded-full border border-slate-200 bg-surface text-sm text-slate-700 hover:border-brand-300 hover:text-brand-700 hover:bg-brand-50 text-left">
        {s}
      </button>
    ))}
  </div>
);

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = '', ...rest }) => (
  <div className={`rounded-2xl border ${/\bbg-/.test(className) ? '' : 'bg-surface'} ${/\bborder-[a-z]/.test(className) ? '' : 'border-slate-200'} ${className}`} {...rest} />
);

// ---------- forms ----------

export const inputCls = (invalid?: boolean) =>
  `w-full h-11 px-3.5 rounded-xl bg-surface border text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-4 transition-colors ${invalid ? 'border-red-400 focus:ring-red-500/20' : 'border-slate-300 focus:border-brand-500 focus:ring-brand-500/20'}`;

/** An error: always an icon and words, never colour alone. */
export const ErrorText: React.FC<{ id?: string; className?: string; children: React.ReactNode }> = ({ id, className = '', children }) => (
  <p id={id} role="alert" className={`flex items-start gap-1.5 text-sm text-red-700 ${className}`}>
    <ExclamationCircleIcon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /><span>{children}</span>
  </p>
);

/** Label + control + inline error. The control gets id, aria-invalid and aria-describedby. */
export const Field: React.FC<{ id: string; label: string; error?: string; hint?: string; className?: string; children: React.ReactElement<Record<string, unknown>> }> =
  ({ id, label, error, hint, className = '', children }) => (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>
      {React.cloneElement(children, { id, 'aria-invalid': !!error || undefined, 'aria-describedby': error ? `${id}-err` : hint ? `${id}-hint` : undefined })}
      {error ? <ErrorText id={`${id}-err`} className="mt-1.5 animate-fade-in">{error}</ErrorText>
        : hint ? <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );

export const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'quietDanger' }> =
  ({ tone = 'primary', className = '', ...rest }) => {
    const tones = {
      primary: 'bg-brand-600 text-white hover:bg-brand-500 dark:hover:bg-brand-400',
      secondary: 'bg-raised text-slate-800 hover:bg-slate-200 border border-slate-200',
      danger: 'bg-red-600 text-white hover:bg-red-700',
      ghost: 'text-slate-700 hover:bg-raised hover:text-slate-900',
      quietDanger: 'text-red-700 hover:bg-red-50 hover:text-red-800',
    };
    return <button className={`press inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full font-semibold disabled:opacity-50 disabled:pointer-events-none ${tones[tone]} ${className}`} {...rest} />;
  };

export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
  <div className={`animate-pulse rounded-xl bg-slate-200/70 ${className}`} aria-hidden="true" />
);

export const EmptyState: React.FC<{ icon: Icon; title: string; children?: React.ReactNode; action?: React.ReactNode }> = ({ icon, title, children, action }) => (
  <div className="text-center py-10 px-4">
    <span className="mx-auto w-14 h-14 rounded-full bg-peach-100 text-peach-700 grid place-items-center">{React.cloneElement(icon, { className: 'w-7 h-7' })}</span>
    <p className="mt-4 font-display text-lg font-semibold text-slate-900">{title}</p>
    {children && <p className="mt-1 text-sm text-slate-600 max-w-sm mx-auto">{children}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from the previous value to `value` over ~600 ms (instantly with reduced motion). The first render
 *  shows the real value: counting up from 0 made a 12 kg dog read as 10.6 kg for half a second. */
export function useCountUp(value: number, decimals = 0) {
  const [shown, setShown] = React.useState(value);
  const from = React.useRef(value);
  React.useEffect(() => {
    if (reducedMotion()) { setShown(value); from.current = value; return; }
    const start = performance.now(), a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 600), e = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown.toFixed(decimals);
}
export const CountUp: React.FC<{ value: number; decimals?: number }> = ({ value, decimals }) => <>{useCountUp(value, decimals)}</>;

// ---------- modal / sheet with enter and exit ----------

/** Native <dialog> (focus trap, Escape) with an exit animation. Bottom sheet on phones, centred on larger screens. */
export const Modal: React.FC<{ open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode }> = ({ open, onClose, title, children, footer }) => {
  const ref = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId(); // unique per dialog: a screen can hold several, and each needs its own name
  const [closing, setClosing] = React.useState(false);
  React.useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setClosing(false); d.showModal(); }
    if (!open && d.open) {
      setClosing(true);
      const t = setTimeout(() => { d.close(); setClosing(false); }, reducedMotion() ? 0 : 180);
      return () => clearTimeout(t);
    }
  }, [open]);
  return (
    <dialog ref={ref} onCancel={e => { e.preventDefault(); onClose(); }} aria-labelledby={titleId}
      onClick={e => { if (e.target === ref.current) onClose(); }}
      className={`m-0 sm:m-auto mt-auto w-full max-w-none sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-surface text-slate-800 p-0 shadow-lift backdrop:bg-slate-950/40 ${closing ? 'animate-sink backdrop:animate-fade-out' : 'animate-sheet-in sm:animate-pop-in backdrop:animate-fade-in'}`}>
      <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[85vh] overflow-y-auto">
        <span className="sm:hidden block mx-auto -mt-2 mb-4 w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
        <h2 id={titleId} className="font-display text-xl font-semibold text-slate-900">{title}</h2>
        <div className="mt-3">{children}</div>
        {footer && <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">{footer}</div>}
      </div>
    </dialog>
  );
};

export const ConfirmDialog: React.FC<{ open: boolean; title: string; body: React.ReactNode; confirmLabel: string; onConfirm: () => void; onCancel: () => void }> =
  ({ open, title, body, confirmLabel, onConfirm, onCancel }) => (
    <Modal open={open} onClose={onCancel} title={title}
      footer={<><Button tone="secondary" onClick={onCancel} autoFocus>Cancel</Button><Button tone="danger" onClick={onConfirm}>{confirmLabel}</Button></>}>
      <div className="text-sm text-slate-600">{body}</div>
    </Modal>
  );

// ---------- toasts ----------

export interface ToastInput { title: string; detail?: string; tone?: 'default' | 'success' | 'warning' | 'urgent'; action?: { label: string; onClick: () => void }; duration?: number }
interface ToastItem extends ToastInput { id: number; leaving?: boolean }
const ToastCtx = React.createContext<(t: ToastInput) => void>(() => {});
export const useToast = () => React.useContext(ToastCtx);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const seq = React.useRef(0);
  const dismiss = React.useCallback((id: number) => {
    setItems(xs => xs.map(x => x.id === id ? { ...x, leaving: true } : x));
    setTimeout(() => setItems(xs => xs.filter(x => x.id !== id)), reducedMotion() ? 0 : 180);
  }, []);
  const push = React.useCallback((t: ToastInput) => {
    const id = ++seq.current;
    setItems(xs => [...xs.slice(-3), { ...t, id }]);
    setTimeout(() => dismiss(id), t.duration ?? (t.action ? 8000 : 5000));
  }, [dismiss]);
  const tone = { default: 'bg-brand-950 text-white', success: 'bg-brand-950 text-white', warning: 'bg-amber-700 text-white', urgent: 'bg-red-700 text-white' };
  const dot = { default: '', success: 'bg-green-400', warning: 'bg-white', urgent: 'bg-white' };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed z-[60] inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] lg:bottom-6 lg:left-auto lg:right-6 lg:w-96 flex flex-col gap-2 pointer-events-none" role="status" aria-live="polite">
        {items.map(t => (
          <div key={t.id} className={`theme-light pointer-events-auto flex items-start gap-3 rounded-2xl px-4 py-3 shadow-lift ${tone[t.tone ?? 'default']} ${t.leaving ? 'animate-toast-out' : 'animate-toast-in'}`}>
            {t.tone && t.tone !== 'default' && <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${dot[t.tone]}`} aria-hidden="true" />}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm">{t.title}</p>
              {t.detail && <p className="text-sm opacity-85 mt-0.5">{t.detail}</p>}
            </div>
            {t.action && (
              <button onClick={() => { t.action!.onClick(); dismiss(t.id); }} className="shrink-0 h-9 px-3 rounded-lg font-semibold text-sm bg-white/15 hover:bg-white/25">{t.action.label}</button>
            )}
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="shrink-0 w-9 h-9 -mr-2 rounded-lg grid place-items-center hover:bg-white/15"><CloseIcon className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
};
