import React, { useState, useRef, useEffect } from 'react';
import { Pet, Message } from '../types';
import { ChatBubbleIcon } from './icons/FeatureIcons';
import { SendIcon } from './icons/SendIcon';
import { BackIcon } from './icons/ActionIcons';
import { search, MIN_SCORE, TOPICS } from '../lib/retrieval';
import { findRedFlags } from '../lib/symptomModel';

interface VirtualVetChatbotProps {
  pet: Pet;
  onBack: () => void;
}

const REMINDER = 'General information from offline notes - not a substitute for a vet.';

function answer(question: string): string {
  const red = findRedFlags(question);
  const hits = search(question);
  const parts: string[] = [];
  if (red.length) {
    parts.push(`⚠️ That sounds like it could be an emergency (${red.join(', ')}). Please contact a vet or emergency clinic now rather than relying on this assistant.`);
  }
  if (!hits.length || hits[0].score < MIN_SCORE) {
    parts.push(`I couldn't find a good match in my offline notes. Try rephrasing, or ask about one of these topics:\n${TOPICS.slice(0, 12).map(t => `• ${t}`).join('\n')}\n…and more (diet, vaccines, behaviour, small pets).`);
  } else {
    parts.push(`From "${hits[0].doc.topic}":\n${hits[0].doc.text}`);
    const second = hits[1];
    if (second && second.score >= Math.max(MIN_SCORE, hits[0].score * 0.75)) parts.push(`Related - "${second.doc.topic}":\n${second.doc.text}`);
  }
  parts.push(REMINDER);
  return parts.join('\n\n');
}

export const VirtualVetChatbot: React.FC<VirtualVetChatbotProps> = ({ pet, onBack }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'initial',
      role: 'model',
      text: `Hi! I'm an offline vet-info assistant. I don't generate answers - I search a built-in library of ${TOPICS.length} pet-care notes and show the passage that best matches your question about ${pet.name}. Try "how often should I trim nails?" or "is chocolate dangerous?".`,
    },
  ]);
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); // may return a Promise in newer browsers; don't return it
  }, [messages]);

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setMessages(prev => [
      ...prev,
      { id: `${Date.now()}`, role: 'user', text },
      { id: `${Date.now() + 1}`, role: 'model', text: answer(text) },
    ]);
    setInput('');
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 flex flex-col h-screen">
      <div className="bg-surface rounded-2xl shadow-lg flex flex-col h-full w-full animate-fade-in">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ChatBubbleIcon className="h-6 w-6 text-indigo-500" />
            <h2 className="text-lg font-semibold text-slate-800">Vet Info Assistant</h2>
            <span className="hidden sm:inline text-xs text-slate-400">offline search, not a chatbot</span>
          </div>
          <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition-colors">
            <BackIcon className="w-4 h-4" />
            Dashboard
          </button>
        </div>
        <div className="flex-grow p-4 sm:p-6 overflow-y-auto space-y-6">
          {messages.map(msg => (
            <div key={msg.id} className={`flex items-end gap-3 max-w-xl ${msg.role === 'user' ? 'justify-end ml-auto' : 'justify-start'}`}>
              {msg.role === 'model' && <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 self-start"><ChatBubbleIcon className="w-5 h-5 text-indigo-500" /></div>}
              <div className={`rounded-2xl p-3 ${msg.role === 'user' ? 'bg-indigo-500 text-white rounded-br-none' : 'bg-slate-100 text-slate-700 rounded-bl-none'}`}>
                <p className="text-sm whitespace-pre-wrap">{msg.text}</p>
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
        <div className="p-4 border-t border-slate-200 bg-surface rounded-b-2xl">
          <form onSubmit={handleSendMessage} className="flex items-center gap-3">
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={`Ask a question about ${pet.name}...`}
              className="flex-grow px-4 py-2 bg-slate-100 border border-transparent rounded-full focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-surface transition"
              aria-label="Chat input"
            />
            <button type="submit" disabled={!input.trim()} className="bg-indigo-500 text-white rounded-full p-2.5 hover:bg-indigo-600 disabled:bg-indigo-300 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500" aria-label="Send message">
              <SendIcon className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
