
import React, { useState, useMemo, useEffect } from 'react';
import { PetLibraryEntry } from '../types';
import { CloseIcon } from './icons/ActionIcons';
import { PageHeader } from './ui';
import { BookOpenIcon, SearchIcon } from './icons/FeatureIcons';
import { PET_LIBRARY_DATA } from './pet-library-data';

interface PetLibraryProps {
  onBack: () => void;
}

const alphabet = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

const TILES = ['bg-coral-100 text-coral-700', 'bg-indigo-100 text-indigo-700', 'bg-amber-100 text-amber-700', 'bg-violet-100 text-violet-700', 'bg-sky-100 text-sky-700', 'bg-green-100 text-green-700'];

export const PetLibrary: React.FC<PetLibraryProps> = ({ onBack }) => {
    const [pets] = useState<PetLibraryEntry[]>(PET_LIBRARY_DATA);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeLetter, setActiveLetter] = useState('All');
    
    const [selectedPet, setSelectedPet] = useState<PetLibraryEntry | null>(null);

    const filteredPets = useMemo(() => {
        return pets.filter(pet => {
            const matchesLetter = activeLetter === 'All' || pet.name.toUpperCase().startsWith(activeLetter);
            const matchesSearch = pet.name.toLowerCase().includes(searchTerm.toLowerCase());
            return matchesLetter && matchesSearch;
        });
    }, [pets, searchTerm, activeLetter]);

    const groupedPets = useMemo(() => {
        return filteredPets.reduce((acc, pet) => {
            (acc[pet.category] = acc[pet.category] || []).push(pet);
            return acc;
        }, {} as Record<string, PetLibraryEntry[]>);
    }, [filteredPets]);

    const handleSelectPet = (pet: PetLibraryEntry) => {
        setSelectedPet(pet);
    };

    const categories = Object.keys(groupedPets).sort();
    const tileFor = (category: string) => TILES[[...new Set(pets.map(p => p.category))].sort().indexOf(category) % TILES.length];

    useEffect(() => {
        if (!selectedPet) return;
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelectedPet(null);
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [selectedPet]);

    return (
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10">
            <PageHeader icon={<BookOpenIcon />} tile="bg-violet-100 text-violet-700" title="Pet Library" onBack={onBack}
                subtitle={`Care profiles for ${pets.length} species and breeds.`} />

            <div className="sticky top-16 lg:top-4 z-20 rounded-3xl bg-surface/90 backdrop-blur border border-slate-200 shadow-soft p-4 mb-6 space-y-3">
                <div className="relative">
                    <input type="search" placeholder="Search by name" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} aria-label="Search the library"
                        className="w-full h-12 pl-11 pr-4 rounded-2xl bg-slate-100 border border-transparent text-slate-800 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 focus:bg-surface" />
                    <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                </div>
                <div className="flex gap-1 overflow-x-auto pb-1 -mx-1 px-1" role="group" aria-label="Filter by first letter">
                    {['All', ...alphabet].map(letter => (
                        <button key={letter} onClick={() => setActiveLetter(letter)} aria-pressed={activeLetter === letter}
                            className={`shrink-0 min-w-9 h-9 px-2.5 rounded-lg text-xs font-semibold transition ${activeLetter === letter ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{letter}</button>
                    ))}
                </div>
            </div>

            {categories.length ? (
                <div className="space-y-8">
                    {categories.map((category, ci) => (
                        <section key={category} className="animate-rise" style={{ animationDelay: `${Math.min(ci, 6) * 40}ms` }}>
                            <h2 className="text-lg font-bold text-slate-900 mb-3">{category} <span className="text-slate-400 font-medium">{groupedPets[category].length}</span></h2>
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                                {groupedPets[category].map(pet => (
                                    <button key={pet.name} onClick={() => handleSelectPet(pet)}
                                        className="group flex items-center gap-3 p-3 rounded-2xl bg-surface border border-slate-200 shadow-soft text-left hover:-translate-y-0.5 hover:shadow-lift transition duration-200">
                                        <span className={`w-10 h-10 shrink-0 rounded-xl grid place-items-center font-bold ${tileFor(category)}`}>{pet.name.charAt(0)}</span>
                                        <span className="font-semibold text-slate-800 text-sm leading-tight">{pet.name}</span>
                                    </button>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            ) : (
                <div className="rounded-3xl border-2 border-dashed border-slate-300 p-10 text-center">
                    <p className="font-semibold text-slate-800">Nothing matches "{searchTerm}"{activeLetter !== 'All' && ` under ${activeLetter}`}</p>
                    <button onClick={() => { setSearchTerm(''); setActiveLetter('All'); }} className="mt-3 h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 font-semibold text-slate-800">Clear filters</button>
                </div>
            )}

            {selectedPet && (
                <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="lib-title">
                    <button className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm animate-fade-in" onClick={() => setSelectedPet(null)} aria-label="Close" />
                    <div className="relative w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-surface shadow-lift animate-rise">
                        <header className="p-5 border-b border-slate-200 flex items-center gap-3 shrink-0">
                            <span className={`w-11 h-11 rounded-xl grid place-items-center font-bold ${tileFor(selectedPet.category)}`}>{selectedPet.name.charAt(0)}</span>
                            <div className="flex-1 min-w-0">
                                <h2 id="lib-title" className="text-xl font-bold text-slate-900 truncate">{selectedPet.name}</h2>
                                <p className="text-sm text-slate-500">{selectedPet.category}</p>
                            </div>
                            <button autoFocus onClick={() => setSelectedPet(null)} className="w-11 h-11 grid place-items-center rounded-xl hover:bg-slate-100" aria-label="Close">
                                <CloseIcon className="w-5 h-5 text-slate-600" />
                            </button>
                        </header>
                        <div className="overflow-y-auto p-5 sm:p-6 space-y-5">
                            {([['History and origin', selectedPet.details.history], ['Temperament', selectedPet.details.temperament],
                               ['Looks', selectedPet.details.physicalCharacteristics], ['Care', selectedPet.details.careRequirements]] as const).map(([h, t]) => (
                                <section key={h}>
                                    <h3 className="font-bold text-slate-900 mb-1">{h}</h3>
                                    <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{t}</p>
                                </section>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
