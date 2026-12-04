import React, { useState, useRef, useEffect } from 'react';
import { Pet, Message } from '../types';
import { SparklesIcon } from './icons/SparklesIcon';
import { SendIcon } from './icons/SendIcon';
import { AnalysisCard } from './AnalysisCard';
import { BackIcon } from './icons/ActionIcons';
import { triage, SymptomModel } from '../lib/symptomModel';
import { addFeedback, addHistory } from '../lib/store';

interface SymptomCheckerProps {
  pet: Pet;
  onBack: () => void;
}

const FeedbackRow: React.FC<{ msg: Message; classes: string[] }> = ({ msg, classes }) => {
  const [done, setDone] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const top = msg.predictions![0];
  const save = (label: string) => {
    addFeedback({ task: 'symptom', label, predicted: top.label, confidence: top.prob, text: msg.input });
    setDone(label);
  };
  if (done) return <p className="text-xs text-slate-500 px-1 pt-2">Thanks - saved as "{done}" for retraining (stored only on this device).</p>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 px-1 pt-2">
      <span>Was "{top.label}" the right category?</span>
      <button onClick={() => save(top.label)} className="px-2 py-1 rounded-full bg-green-100 text-green-700 hover:bg-green-200 font-semibold">✓ Yes</button>
      {picking ? (
        <select autoFocus defaultValue="" onChange={e => e.target.value && save(e.target.value)} className="px-2 py-1 rounded border border-slate-300 bg-surface">
          <option value="" disabled>Correct category…</option>
          {classes.filter(c => c !== top.label).map(c => <option key={c} value={c}>{c}</option>)}
          <option value="Other">None of these</option>
        </select>
      ) : (
        <button onClick={() => setPicking(true)} className="px-2 py-1 rounded-full bg-slate-200 hover:bg-slate-300 font-semibold">No, correct it</button>
      )}
    </div>
  );
};

export const SymptomChecker: React.FC<SymptomCheckerProps> = ({ pet, onBack }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'initial',
      role: 'model',
      text: `Hello! Describe what you're noticing with ${pet.name} and I'll give a preliminary, offline triage. I recognise five problem areas (skin, digestive, parasites, ears, mobility) and always check for emergency warning signs.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [model, setModel] = useState<SymptomModel | null>(null);
  const [loadError, setLoadError] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}models/symptoms.json`)
      .then(r => r.json())
      .then(setModel)
      .catch(err => {
        console.error('Could not load symptom model', err);
        setLoadError(true);
      });
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); // may return a Promise in newer browsers; don't return it
  }, [messages]);

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || !model) return;
    const { result, predictions } = triage(model, text);
    setMessages(prev => [
      ...prev,
      { id: `${Date.now()}`, role: 'user', text },
      { id: `${Date.now() + 1}`, role: 'model', text: '', analysis: result, predictions, input: text },
    ]);
    addHistory('Symptom check', `${result.urgencyLevel}: ${result.possibleIssues[0]}`);
    setInput('');
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 flex flex-col h-screen">
      <div className="bg-surface rounded-2xl shadow-lg flex flex-col h-full w-full animate-fade-in">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SparklesIcon className="h-6 w-6 text-indigo-500" />
            <h2 className="text-lg font-semibold text-slate-800">Symptom Checker</h2>
            <span className="hidden sm:inline text-xs text-slate-400">offline model</span>
          </div>
          <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition-colors">
            <BackIcon className="w-4 h-4" />
            Dashboard
          </button>
        </div>
        <div className="flex-grow p-4 sm:p-6 overflow-y-auto space-y-6">
          {messages.map(msg => (
            <div key={msg.id} className={`flex items-end gap-3 max-w-xl ${msg.role === 'user' ? 'justify-end ml-auto' : 'justify-start'}`}>
              {msg.role === 'model' && <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 self-start"><SparklesIcon className="w-5 h-5 text-indigo-500" /></div>}
              <div className={`rounded-2xl ${msg.role === 'user' ? 'bg-indigo-500 text-white p-3 rounded-br-none' : 'bg-slate-100 text-slate-700'}`}>
                {msg.text && <p className="text-sm p-3 whitespace-pre-wrap">{msg.text}</p>}
                {msg.analysis && <AnalysisCard analysis={msg.analysis} />}
                {msg.predictions && model && <div className="px-2 pb-2"><FeedbackRow msg={msg} classes={model.classes} /></div>}
              </div>
            </div>
          ))}
          {loadError && <p className="text-sm text-red-600">The symptom model failed to load. Reload the page to try again.</p>}
          <div ref={messagesEndRef} />
        </div>
        <div className="p-4 border-t border-slate-200 bg-surface rounded-b-2xl">
          <form onSubmit={handleSendMessage} className="flex items-center gap-3">
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={`Describe ${pet.name}'s symptoms...`}
              className="flex-grow px-4 py-2 bg-slate-100 border border-transparent rounded-full focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-surface transition"
              disabled={!model}
              aria-label="Symptom input"
            />
            <button type="submit" disabled={!model || !input.trim()} className="bg-indigo-500 text-white rounded-full p-2.5 hover:bg-indigo-600 disabled:bg-indigo-300 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500" aria-label="Send message">
              <SendIcon className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
