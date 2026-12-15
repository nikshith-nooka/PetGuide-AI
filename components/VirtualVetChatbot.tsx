import React, { useState, useRef, useEffect } from 'react';
import { Pet } from '../types';
import { ChatBubbleIcon } from './icons/FeatureIcons';
import { SendIcon } from './icons/SendIcon';
import { ShieldAlertIcon } from './icons/InfoIcons';
import { search, MIN_SCORE, TOPICS } from '../lib/retrieval';
import { findRedFlags } from '../lib/symptomModel';
import { PageHeader, ModelBadge, TypingDots, Chips } from './ui';
import { ASK_KEY } from '../lib/routes';

interface VirtualVetChatbotProps {
  pet: Pet;
  onBack: () => void;
}

interface Reply { emergency: string[]; hits: { topic: string; text: string }[] }
type ChatMsg = { id: string; role: 'user'; text: string } | { id: string; role: 'bot'; reply: Reply };

const SUGGESTIONS = ['How often should I trim nails?', 'Is chocolate dangerous?', 'When are puppy vaccines due?', 'How do I clean ears?'];

function answer(question: string, species: Pet['species']): Reply {
  const hits = search(question, 3, { species });
  const good = hits.length && hits[0].score >= MIN_SCORE ? [hits[0]] : [];
  const second = hits[1];
  if (good.length && second && second.score >= Math.max(MIN_SCORE, hits[0].score * 0.75)) good.push(second);
  return { emergency: findRedFlags(question), hits: good.map(h => ({ topic: h.doc.topic, text: h.doc.text })) };
}

const BotReply: React.FC<{ reply: Reply; onPick: (s: string) => void }> = ({ reply, onPick }) => (
  <div className="space-y-3">
    {reply.emergency.length > 0 && (
      <div className="flex gap-3 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm">
        <ShieldAlertIcon className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
        <p className="text-red-800"><strong>This could be an emergency</strong> ({reply.emergency.join(', ')}). Contact a vet or emergency clinic now rather than relying on this assistant.</p>
      </div>
    )}
    {reply.hits.length === 0 ? (
      <div className="px-4 py-3 rounded-2xl rounded-tl-md bg-slate-100 text-sm text-slate-700 space-y-3">
        <p>I couldn't find a close match in the offline notes. Try rephrasing, or pick a topic:</p>
        <Chips items={TOPICS.slice(0, 6)} onPick={onPick} />
      </div>
    ) : reply.hits.map((h, i) => (
      <article key={h.topic} className={`rounded-2xl rounded-tl-md border text-sm ${i === 0 ? 'bg-surface border-slate-200 shadow-soft' : 'bg-slate-50 border-slate-200'}`}>
        <p className="px-4 pt-3 text-xs font-semibold text-brand-700">{i === 0 ? 'From the notes' : 'Related'}: {h.topic}</p>
        <p className="px-4 pb-4 pt-1 text-slate-700 leading-relaxed whitespace-pre-wrap">{h.text}</p>
      </article>
    ))}
  </div>
);

export const VirtualVetChatbot: React.FC<VirtualVetChatbotProps> = ({ pet, onBack }) => {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); // may return a Promise in newer browsers; don't return it
  }, [messages, thinking]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || thinking) return;
    setMessages(prev => [...prev, { id: `${Date.now()}`, role: 'user', text }]);
    setInput('');
    setThinking(true);
    // Search is instant; a short pause keeps the exchange readable.
    setTimeout(() => {
      setMessages(prev => [...prev, { id: `${Date.now()}`, role: 'bot', reply: answer(text, pet.species) }]);
      setThinking(false);
    }, 300);
  };

  // A question handed over from another screen (care guides): ask it once on arrival.
  useEffect(() => {
    const q = sessionStorage.getItem(ASK_KEY);
    if (q) { sessionStorage.removeItem(ASK_KEY); send(q); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const avatar = <span className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 grid place-items-center shrink-0"><ChatBubbleIcon className="w-5 h-5" /></span>;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 pt-6 flex flex-col h-[calc(100dvh-8rem)] lg:h-[100dvh] lg:pb-6">
      <PageHeader icon={<ChatBubbleIcon />} title="Vet assistant" onBack={onBack}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2">Answers come from {TOPICS.length} built-in care notes. <ModelBadge>Works offline</ModelBadge></span>} />
      <div className="flex-1 min-h-0 rounded-2xl bg-surface border border-slate-200 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5" aria-live="polite">
          <div className="flex items-start gap-3">
            {avatar}
            <div className="space-y-3 max-w-2xl">
              <p className="inline-block px-4 py-3 rounded-2xl rounded-tl-md bg-slate-100 text-slate-700 text-sm leading-relaxed">
                Ask anything about caring for {pet.name}. I search the built-in care notes and show the passage that fits best. I don't make up answers.
              </p>
              {messages.length === 0 && <Chips items={SUGGESTIONS} onPick={send} />}
            </div>
          </div>
          {messages.map(m => m.role === 'user' ? (
            <div key={m.id} className="flex justify-end animate-rise">
              <p className="max-w-[80%] px-4 py-3 rounded-2xl rounded-br-md bg-brand-600 text-white text-sm">{m.text}</p>
            </div>
          ) : (
            <div key={m.id} className="flex items-start gap-3 animate-rise">
              {avatar}
              <div className="min-w-0 flex-1 max-w-2xl"><BotReply reply={m.reply} onPick={send} /></div>
            </div>
          ))}
          {thinking && <div className="flex items-start gap-3">{avatar}<TypingDots /></div>}
          <div ref={messagesEndRef} />
        </div>
        <p className="px-4 sm:px-6 pb-2 text-xs text-slate-500">General information only, not a substitute for a vet.</p>
        <form onSubmit={e => { e.preventDefault(); send(input); }} className="p-3 sm:p-4 pt-0 sm:pt-0 flex items-center gap-2">
          <input
            name="message"
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder={`Ask about ${pet.name}`}
            className="flex-1 h-12 px-4 rounded-2xl bg-slate-100 border border-transparent text-slate-800 placeholder:text-slate-500 focus:outline-none focus:border-brand-400 focus:bg-surface transition"
            aria-label="Your question"
          />
          <button type="submit" disabled={!input.trim() || thinking} aria-label="Send"
            className="w-12 h-12 grid place-items-center rounded-2xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40 disabled:cursor-not-allowed transition">
            <SendIcon className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
};
