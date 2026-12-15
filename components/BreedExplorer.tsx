// Breed explorer: browse, search and filter every breed in PetGuide's notes, see each one's facts with sources,
// compare up to three and find breeds like your pet's. Facts the notes don't state show as missing.
import React, { useMemo, useState } from 'react';
import type { Pet } from '../types';
import type { CoatType } from '../data/breeds';
import { BREED_ENTRIES, NEED_LABEL, filterBreeds, similarBreeds, type BreedEntry, type BreedFilter, type Energy, type NeedId, type Size } from '../lib/breedExplorer';
import { Button, Card, EmptyState, Modal, PageHeader, inputCls } from './ui';
import { BookOpenIcon, SearchIcon } from './icons/FeatureIcons';

const MISSING = <span className="text-slate-500 italic">Not in PetGuide's notes</span>;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const FILTERS: { key: keyof BreedFilter; label: string; options: [string, string][] }[] = [
  { key: 'species', label: 'Species', options: [['dog', 'Dogs'], ['cat', 'Cats']] },
  { key: 'size', label: 'Size', options: (['small', 'medium', 'large', 'giant'] as Size[]).map(s => [s, cap(s)]) },
  { key: 'coat', label: 'Coat', options: (['short', 'double', 'long', 'silky', 'wire', 'hairless'] as CoatType[]).map(c => [c, cap(c)]) },
  { key: 'energy', label: 'Energy', options: (['low', 'moderate', 'high'] as Energy[]).map(e => [e, cap(e)]) },
  { key: 'need', label: 'Care needs', options: (Object.keys(NEED_LABEL) as NeedId[]).map(n => [n, NEED_LABEL[n]]) },
];

/** One fact row: the value and where it comes from, or "not in the notes". */
const FactRow: React.FC<{ label: string; fact?: { value: string; source: string; quote?: string } }> = ({ label, fact }) => (
  <div className="py-2.5">
    <dt className="text-xs font-semibold text-slate-500">{label}</dt>
    <dd className="text-sm text-slate-800 mt-0.5">
      {fact ? <>{cap(fact.value)}<span className="block text-xs text-slate-500 mt-0.5">{fact.quote ? <>"{fact.quote}" </> : null}Source: {fact.source}</span></> : MISSING}
    </dd>
  </div>
);

const Detail: React.FC<{ b: BreedEntry }> = ({ b }) => (
  <div className="space-y-4 text-sm">
    <dl className="divide-y divide-slate-200">
      <FactRow label="Species" fact={{ value: b.species, source: b.recognised ? 'PetGuide breed notes' : 'PetGuide pet library' }} />
      <FactRow label="Coat" fact={b.coat} />
      <FactRow label="Size" fact={b.size} />
      <FactRow label="Energy" fact={b.energy} />
      <FactRow label="Typical lifespan" fact={b.lifespan} />
    </dl>
    <section>
      <h3 className="font-semibold text-slate-900">Seen more often in this breed</h3>
      {b.health ? (
        <>
          <ul className="mt-1.5 list-disc pl-5 text-slate-700 space-y-0.5">{b.health.value.map(h => <li key={h}>{h}</li>)}</ul>
          <p className="mt-1.5 text-xs text-slate-500">This doesn't mean a {b.name} has or will get these. Ask your vet which checks make sense. Source: {b.health.source}.</p>
        </>
      ) : <p className="mt-1">{MISSING}</p>}
    </section>
    {b.needs.length > 0 && (
      <section>
        <h3 className="font-semibold text-slate-900">Care needs</h3>
        <ul className="mt-1.5 space-y-1 text-slate-700">{b.needs.map(n => <li key={n.id}><strong className="font-semibold">{NEED_LABEL[n.id]}</strong>: {n.because}</li>)}</ul>
      </section>
    )}
    {b.notes.map(n => (
      <section key={n.label}>
        <h3 className="font-semibold text-slate-900">{n.label}</h3>
        <p className="mt-1 text-slate-700 leading-relaxed">{n.text}</p>
        <p className="text-xs text-slate-500 mt-0.5">Source: {n.source}</p>
      </section>
    ))}
    <p className="text-xs text-slate-500">{b.recognised ? 'The breed photo check can recognise this breed.' : 'The breed photo check doesn\'t know this breed yet.'}</p>
  </div>
);

const Compare: React.FC<{ list: BreedEntry[] }> = ({ list }) => {
  const rows: [string, (b: BreedEntry) => React.ReactNode][] = [
    ['Species', b => cap(b.species)], ['Coat', b => (b.coat ? cap(b.coat.value) : MISSING)], ['Size', b => (b.size ? cap(b.size.value) : MISSING)],
    ['Energy', b => (b.energy ? cap(b.energy.value) : MISSING)], ['Lifespan', b => b.lifespan?.value ?? MISSING],
    ['Care needs', b => (b.needs.length ? b.needs.map(n => NEED_LABEL[n.id]).join(', ') : MISSING)],
    ['Seen more often', b => b.health?.value.join(', ') ?? MISSING],
  ];
  return (
    <div className="overflow-x-auto -mx-2">
      <table className="w-full text-sm text-left align-top">
        <thead><tr><th className="p-2" /><>{list.map(b => <th key={b.id} scope="col" className="p-2 font-display text-base text-slate-900">{b.name}</th>)}</></tr></thead>
        <tbody className="divide-y divide-slate-200">
          {rows.map(([label, get]) => (
            <tr key={label}><th scope="row" className="p-2 text-xs font-semibold text-slate-500 align-top whitespace-nowrap">{label}</th>{list.map(b => <td key={b.id} className="p-2 align-top text-slate-700">{get(b)}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <p className="px-2 mt-2 text-xs text-slate-500">"Seen more often" means more common in the breed than in pets overall, not that a pet has it.</p>
    </div>
  );
};

export const BreedExplorer: React.FC<{ pet: Pet | null; onBack: () => void }> = ({ pet, onBack }) => {
  const [filter, setFilter] = useState<BreedFilter>({});
  const [open, setOpen] = useState<BreedEntry | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [showLike, setShowLike] = useState(false);
  const list = useMemo(() => filterBreeds(filter), [filter]);
  const mine = pet ? BREED_ENTRIES.find(b => b.name === pet.breed) : undefined;
  const like = useMemo(() => (mine ? similarBreeds(mine.id) : []), [mine]);
  const togglePick = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : p.length < 3 ? [...p, id] : p));
  const set = (k: keyof BreedFilter, v: string) => setFilter(f => ({ ...f, [k]: v || undefined }));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
      <PageHeader icon={<BookOpenIcon />} title="Breed explorer" onBack={onBack}
        subtitle={`${BREED_ENTRIES.length} dog and cat breeds from PetGuide's breed notes and pet library. Anything the notes don't say is marked as missing.`} />

      {mine && (
        <Card className="p-4 sm:p-5 mb-5 flex flex-wrap items-center gap-3">
          <p className="flex-1 min-w-[14rem] text-sm text-slate-700">{pet!.name} is a {mine.name}. See breeds with the most in common, from the facts in the notes.</p>
          <Button tone="secondary" onClick={() => setShowLike(s => !s)} aria-expanded={showLike}>{showLike ? 'Hide' : 'Find breeds like mine'}</Button>
          {showLike && (
            <ul className="w-full grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {like.length ? like.map(({ breed, reasons }) => (
                <li key={breed.id}><button onClick={() => setOpen(breed)} className="press w-full text-left rounded-xl bg-raised hover:bg-slate-100 p-3">
                  <span className="block font-semibold text-slate-900">{breed.name}</span>
                  <span className="block text-xs text-slate-600 mt-0.5">In common: {reasons.join('; ')}</span>
                </button></li>
              )) : <li className="text-sm text-slate-600">No close matches in the notes.</li>}
            </ul>
          )}
        </Card>
      )}

      <div className="rounded-2xl bg-surface border border-slate-200 p-4 mb-5 space-y-3">
        <div className="relative">
          <SearchIcon className="w-5 h-5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input type="search" name="breed-search" aria-label="Search breeds" placeholder="Search by name" value={filter.q ?? ''} onChange={e => set('q', e.target.value)} className={`${inputCls()} pl-11`} />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {FILTERS.map(f => (
            <label key={f.key} className="text-xs font-semibold text-slate-600">
              {f.label}
              <select value={(filter[f.key] as string) ?? ''} onChange={e => set(f.key, e.target.value)} className={`${inputCls()} mt-1 text-sm font-normal`}>
                <option value="">Any</option>
                {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-500" role="status">{list.length} breed{list.length === 1 ? '' : 's'}. Size, coat and energy filters only match breeds whose notes state them.</p>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<SearchIcon />} title="No breeds match" action={<Button tone="secondary" onClick={() => setFilter({})}>Clear filters</Button>}>Try fewer filters.</EmptyState>
      ) : (
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-20">
          {list.map(b => (
            <li key={b.id}>
              <Card className="p-4 h-full flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold text-slate-900">{b.name}</h2>
                  <span className="text-xs font-semibold text-slate-500 shrink-0">{cap(b.species)}</span>
                </div>
                <p className="mt-1 text-sm text-slate-600 flex-1">
                  {[b.size && `${cap(b.size.value)} size`, b.coat && `${b.coat.value} coat`, b.energy && `${b.energy.value} energy`, b.lifespan?.value].filter(Boolean).join(' · ') || 'Few facts in the notes'}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <Button tone="secondary" className="h-9 px-4 text-sm" onClick={() => setOpen(b)} aria-label={`${b.name} details`}>Details</Button>
                  <label className="ml-auto inline-flex items-center gap-2 text-sm text-slate-700 min-h-[44px]">
                    <input type="checkbox" checked={picked.includes(b.id)} disabled={!picked.includes(b.id) && picked.length >= 3} onChange={() => togglePick(b.id)} className="w-4 h-4 accent-brand-600" />
                    Compare
                  </label>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {picked.length > 0 && (
        <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-6 inset-x-4 lg:left-auto lg:right-8 lg:w-auto z-20 rounded-2xl bg-surface shadow-lift border border-slate-200 p-3 flex items-center gap-3">
          <p className="text-sm text-slate-700 flex-1">{picked.length} of 3 picked to compare</p>
          <Button tone="ghost" className="h-9 px-3 text-sm" onClick={() => setPicked([])}>Clear</Button>
          <Button className="h-9 px-4 text-sm" disabled={picked.length < 2} onClick={() => setComparing(true)}>Compare</Button>
        </div>
      )}

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''} footer={<Button tone="secondary" onClick={() => setOpen(null)}>Close</Button>}>
        {open && <Detail b={open} />}
      </Modal>
      <Modal open={comparing} onClose={() => setComparing(false)} title="Compare breeds" footer={<Button tone="secondary" onClick={() => setComparing(false)}>Close</Button>}>
        <Compare list={picked.map(id => BREED_ENTRIES.find(b => b.id === id)!)} />
      </Modal>
    </div>
  );
};
