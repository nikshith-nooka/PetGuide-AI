import React, { useState, useRef, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pet, Message } from '../types';
import { SparklesIcon } from './icons/SparklesIcon';
import { SendIcon } from './icons/SendIcon';
import { StethoscopeIcon } from './icons/FeatureIcons';
import { AnalysisCard } from './AnalysisCard';
import { triage, loadSymptomModel, SymptomModel } from '../lib/symptomModel';
import { triageContext } from '../lib/personalize';
import { addFeedback, addHistory } from '../lib/store';
import { PageHeader, ModelBadge, ConfirmControl, TypingDots, Chips, Modal, Button, UrgencyChip, EmptyState, ErrorText } from './ui';
import { create, db } from '../lib/db';
import { ClockIcon } from './icons/ShellIcons';

interface SymptomCheckerProps {
  pet: Pet;
  onBack: () => void;
}

const SUGGESTIONS = ['Scratching his ears and shaking his head', 'Vomited twice today but still eating', 'Limping on a back leg after a walk', 'Ate chocolate about an hour ago'];

const FeedbackRow: React.FC<{ msg: Message; classes: string[] }> = ({ msg, classes }) => {
  const [done, setDone] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const top = msg.predictions![0];
  const save = (label: string) => {
    addFeedback({ task: 'symptom', label, predicted: top.label, confidence: top.prob, text: msg.input });
    setDone(label);
  };
  if (done) return <p className="text-xs text-slate-500">Thanks. Saved as "{done}" to help improve PetGuide. It stays on this device.</p>;
  return (
    <div className="space-y-2">
      <ConfirmControl question={<>Was <strong className="text-slate-800">{top.label}</strong> the right area?</>} onYes={() => save(top.label)} onCorrect={() => setPicking(true)} correcting={picking} />
      {picking && (
        <select name="category" autoFocus defaultValue="" onChange={e => e.target.value && save(e.target.value)} aria-label="Correct category"
          className="h-11 px-3 rounded-xl border border-slate-300 bg-surface text-sm text-slate-800">
          <option value="" disabled>Pick the right area…</option>
          {classes.filter(c => c !== top.label).map(c => <option key={c} value={c}>{c}</option>)}
          <option value="Other">None of these</option>
        </select>
      )}
    </div>
  );
};

export const SymptomChecker: React.FC<SymptomCheckerProps> = ({ pet, onBack }) => {
  const [showPast, setShowPast] = useState(false);
  const past = useLiveQuery(() => db.t('symptomChecks').where('petId').equals(pet.id).reverse().sortBy('createdAt'), [pet.id]);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'initial',
      role: 'model',
      text: `Tell me what you're noticing with ${pet.name}. I'll sort it into one of five areas (skin, digestive, parasites, ears, mobility), check for emergency warning signs, and say how urgent it looks.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [model, setModel] = useState<SymptomModel | null>(null);
  const [loadError, setLoadError] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadSymptomModel(import.meta.env.BASE_URL)
      .then(setModel)
      .catch(err => {
        console.error('Could not load symptom model', err);
        setLoadError(true);
      });
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); // may return a Promise in newer browsers; don't return it
  }, [messages, thinking]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || !model || thinking) return;
    setMessages(prev => [...prev, { id: `${Date.now()}`, role: 'user', text }]);
    setInput('');
    setThinking(true);
    // The model answers in under a millisecond; a short pause keeps the exchange readable.
    setTimeout(() => {
      const { result, predictions } = triage(model, text, triageContext(pet));
      setMessages(prev => [...prev, { id: `${Date.now()}`, role: 'model', text: '', analysis: result, predictions, input: text }]);
      addHistory('Symptom check', `${result.urgencyLevel}: ${result.possibleIssues[0]}`, pet.id);
      create('symptomChecks', { petId: pet.id, input: text.slice(0, 2000), category: predictions[0].label, confidence: predictions[0].prob, urgency: result.urgencyLevel, issues: result.possibleIssues })
        .catch(e => console.error('Symptom check not saved', e));
      setThinking(false);
    }, 350);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 pt-6 flex flex-col h-[calc(100dvh-8rem)] lg:h-[100dvh] lg:pb-6">
      <PageHeader icon={<StethoscopeIcon />} title="Symptom checker" onBack={onBack}
        actions={<Button tone="secondary" onClick={() => setShowPast(true)} className="shrink-0 px-3 sm:px-4" aria-label={`Past checks (${past?.length ?? 0})`}><ClockIcon className="w-5 h-5" /><span className="hidden sm:inline">Past checks</span></Button>}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2">Describe it in your own words. <ModelBadge>Works offline</ModelBadge><span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">Problem-area model trained on synthetic text only</span></span>} />
      <div className="flex-1 min-h-0 rounded-2xl bg-surface border border-slate-200 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5" aria-live="polite">
          {messages.map(msg => msg.role === 'user' ? (
            <div key={msg.id} className="flex justify-end animate-rise">
              <p className="max-w-[80%] px-4 py-3 rounded-2xl rounded-br-md bg-brand-600 text-white text-sm whitespace-pre-wrap">{msg.text}</p>
            </div>
          ) : (
            <div key={msg.id} className="flex items-start gap-3 animate-rise">
              <span className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 grid place-items-center shrink-0"><SparklesIcon className="w-5 h-5" /></span>
              <div className="min-w-0 flex-1 max-w-2xl space-y-3">
                {msg.text && <p className="inline-block px-4 py-3 rounded-2xl rounded-tl-md bg-slate-100 text-slate-700 text-sm leading-relaxed">{msg.text}</p>}
                {msg.analysis && <AnalysisCard analysis={msg.analysis} />}
                {msg.predictions && model && <FeedbackRow msg={msg} classes={model.classes} />}
              </div>
            </div>
          ))}
          {thinking && (
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 grid place-items-center shrink-0"><SparklesIcon className="w-5 h-5" /></span>
              <TypingDots />
            </div>
          )}
          {messages.length === 1 && model && (
            <div className="pl-12 animate-rise">
              <p className="text-xs font-semibold text-slate-500 mb-2">Try one of these</p>
              <Chips items={SUGGESTIONS} onPick={send} />
            </div>
          )}
          {loadError && <ErrorText className="bg-red-50 border border-red-200 rounded-xl p-3">The symptom checker didn't load. Reload the page to try again.</ErrorText>}
          <div ref={messagesEndRef} />
        </div>
        <form onSubmit={e => { e.preventDefault(); send(input); }} className="p-3 sm:p-4 border-t border-slate-200 flex items-center gap-2">
          <input
            name="message"
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder={`Describe ${pet.name}'s symptoms`}
            className="flex-1 h-12 px-4 rounded-2xl bg-slate-100 border border-transparent text-slate-800 placeholder:text-slate-500 focus:outline-none focus:border-brand-400 focus:bg-surface transition"
            disabled={!model}
            aria-label="Describe the symptoms"
          />
          <button type="submit" disabled={!model || !input.trim() || thinking} aria-label="Send"
            className="w-12 h-12 grid place-items-center rounded-2xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40 disabled:cursor-not-allowed transition">
            <SendIcon className="w-5 h-5" />
          </button>
        </form>
      </div>
      <Modal open={showPast} onClose={() => setShowPast(false)} title={`${pet.name}'s past symptom checks`}
        footer={<Button tone="secondary" onClick={() => setShowPast(false)}>Close</Button>}>
        {!past?.length ? (
          <EmptyState icon={<ClockIcon />} title="No checks yet">Each check you run is saved here, so you can show your vet how things changed.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-200">
            {past.map(c => (
              <li key={c.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">{c.category}</p>
                  <UrgencyChip level={c.urgency} />
                </div>
                <p className="text-sm text-slate-600 mt-1 line-clamp-2">"{c.input}"</p>
                <p className="text-xs text-slate-500 mt-1">{new Date(c.createdAt).toLocaleString()}, {Math.round(c.confidence * 100)}% match</p>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
};
