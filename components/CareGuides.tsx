// Care guides library: browse and search the built-in care notes by topic and species. Each guide links to the
// pet's related care-plan items and opens the vet assistant on that note.
import React, { useMemo, useState } from 'react';
import type { Pet, FeatureView } from '../types';
import { GUIDES, TOPIC_LABEL, askAbout, findGuides, type Guide, type GuideTopic } from '../lib/guides';
import { ASK_KEY } from '../lib/routes';
import { useCarePlan } from './CarePlan';
import { Button, Card, EmptyState, PageHeader, inputCls } from './ui';
import { BookOpenIcon, SearchIcon, ChatBubbleIcon } from './icons/FeatureIcons';
import { CheckIcon } from './icons/ShellIcons';

const SPECIES: [string, string][] = [['', 'All pets'], ['dog', 'Dogs'], ['cat', 'Cats'], ['other', 'Other pets']];

const Related: React.FC<{ pet: Pet; guide: Guide; now: Date; onOpen: (v: FeatureView) => void }> = ({ pet, guide, now, onOpen }) => {
  const data = useCarePlan(pet, now);
  const items = (data?.plan ?? []).filter(i => i.status !== 'dismissed' && (guide.planAreas.includes(i.area) || i.source.label === `Care note: ${guide.doc.topic}`));
  if (!items.length) return null;
  return (
    <div className="mt-4 rounded-xl bg-raised p-3">
      <p className="text-xs font-semibold text-slate-600">In {pet.name}'s care plan</p>
      <ul className="mt-1.5 space-y-1">
        {items.slice(0, 4).map(i => <li key={i.id} className="flex items-center gap-2 text-sm text-slate-800"><CheckIcon className="w-4 h-4 text-brand-600 shrink-0" />{i.title}{i.status === 'accepted' || i.status === 'covered' ? <span className="text-xs text-slate-500">(in reminders)</span> : null}</li>)}
      </ul>
      <button onClick={() => onOpen('care_plan')} className="mt-2 text-sm font-semibold text-brand-700 hover:underline">Open the care plan</button>
    </div>
  );
};

export const CareGuides: React.FC<{ pet: Pet | null; now: Date; onOpen: (v: FeatureView) => void; onBack: () => void }> = ({ pet, now, onOpen, onBack }) => {
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState<GuideTopic | ''>('');
  const [species, setSpecies] = useState<string>(pet?.species ?? '');
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => findGuides({ q, topic: topic || undefined, species: (species || undefined) as Guide['species'] }), [q, topic, species]);
  const topics = Object.keys(TOPIC_LABEL) as GuideTopic[];
  const ask = (g: Guide) => { sessionStorage.setItem(ASK_KEY, askAbout(g)); onOpen('chatbot'); };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <PageHeader icon={<BookOpenIcon />} title="Care guides" onBack={onBack}
        subtitle={`${GUIDES.length} built-in care notes on feeding, grooming, parasites, behaviour and more. They work offline. General information, not a substitute for a vet.`} />

      <div className="rounded-2xl bg-surface border border-slate-200 p-4 mb-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <SearchIcon className="w-5 h-5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input type="search" name="guide-search" aria-label="Search care guides" placeholder="Search, e.g. ticks or teeth" value={q} onChange={e => setQ(e.target.value)} className={`${inputCls()} pl-11`} />
          </div>
          <select aria-label="Species" value={species} onChange={e => setSpecies(e.target.value)} className={`${inputCls()} sm:w-44`}>
            {SPECIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Topic">
          {(['', ...topics] as const).map(t => (
            <button key={t || 'all'} role="radio" aria-checked={topic === t} onClick={() => setTopic(t)}
              className={`press min-h-[2.5rem] px-4 rounded-full text-sm font-semibold border ${topic === t ? 'bg-brand-600 text-white border-brand-600' : 'bg-surface text-slate-700 border-slate-200 hover:border-brand-300'}`}>
              {t ? TOPIC_LABEL[t] : 'All topics'}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500" role="status">{list.length} guide{list.length === 1 ? '' : 's'}</p>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<SearchIcon />} title="No guides match" action={<Button tone="secondary" onClick={() => { setQ(''); setTopic(''); setSpecies(''); }}>Show all guides</Button>}>Try another word or topic.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {list.map(g => {
            const isOpen = open === g.doc.topic;
            return (
              <li key={g.doc.topic}>
                <Card className="p-4 sm:p-5">
                  <button onClick={() => setOpen(isOpen ? null : g.doc.topic)} aria-expanded={isOpen} className="w-full flex items-start justify-between gap-3 text-left">
                    <span>
                      <span className="block font-display text-lg font-semibold text-slate-900">{g.doc.topic}</span>
                      <span className="block text-xs font-semibold text-slate-500 mt-0.5">{TOPIC_LABEL[g.topic]} · {g.species === 'dog' ? 'Dogs' : g.species === 'cat' ? 'Cats' : g.species === 'other' ? 'Other pets' : 'All pets'}</span>
                    </span>
                    <span className="text-brand-700 text-sm font-semibold shrink-0">{isOpen ? 'Hide' : 'Read'}</span>
                  </button>
                  {isOpen && (
                    <div className="animate-rise">
                      <p className="mt-3 text-slate-700 leading-relaxed">{g.doc.text}</p>
                      {pet && <Related pet={pet} guide={g} now={now} onOpen={onOpen} />}
                      {pet && <Button tone="secondary" className="mt-4 h-10 text-sm" onClick={() => ask(g)}><ChatBubbleIcon className="w-4 h-4" />Ask the vet assistant</Button>}
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
