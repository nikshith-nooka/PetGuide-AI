// Breed explorer: every dog and cat breed PetGuide has notes on, from the breed notes (data/breeds.ts) and the pet
// library (components/pet-library-data.ts). Pure, tested in scripts/check.ts. Only what those notes say: a fact they
// don't state is left out and shown as missing, never guessed. Size and energy are not fields in the notes, so they
// are read from an explicit phrase ("A small, terrier-like dog", "high-energy") and the sentence is kept as the source.
import { BREEDS, type CoatType } from '../data/breeds.ts';
import { PET_LIBRARY_DATA } from '../components/pet-library-data.ts';

export type Size = 'small' | 'medium' | 'large' | 'giant';
export type Energy = 'low' | 'moderate' | 'high';
export type NeedId = 'grooming' | 'dental' | 'weight' | 'joints' | 'breathing' | 'ears' | 'skin' | 'heart';
export interface Fact<T> { value: T; source: string; quote?: string }
export interface BreedEntry {
  id: string; name: string; species: 'dog' | 'cat';
  coat?: Fact<CoatType>; size?: Fact<Size>; energy?: Fact<Energy>; lifespan?: Fact<string>;
  /** Conditions seen more often in this breed (breed notes only). */
  health?: Fact<string[]>;
  needs: { id: NeedId; because: string }[];
  notes: { label: string; text: string; source: string }[];
  /** The breed photo check can recognise it. */
  recognised: boolean;
}

export const SOURCE_BREED = 'PetGuide breed notes, summarised from AKC, The Kennel Club, CFA/TICA and UFAW breed-health pages';
export const SOURCE_LIBRARY = 'PetGuide pet library';

export const NEED_LABEL: Record<NeedId, string> = {
  grooming: 'Daily grooming', dental: 'Dental care', weight: 'Weight watching', joints: 'Joint care',
  breathing: 'Flat-face breathing care', ears: 'Ear care', skin: 'Skin care', heart: 'Heart checks',
};
const NEED_FROM_HEALTH: [NeedId, RegExp][] = [
  ['dental', /dental|periodont|gingiv|teeth/i], ['weight', /obesity/i], ['joints', /dysplasia|patellar|cruciate|disc disease|perthes/i],
  ['breathing', /brachycephalic/i], ['ears', /ear infection/i], ['skin', /skin|atop|allerg|dermatitis/i], ['heart', /cardiomyopathy|heart|aortic|mitral/i],
];

const sentences = (t: string) => t.split(/(?<=\.)\s+/);
// A size word that describes the animal itself ("A small, terrier-like dog", "Large, slow-maturing breed").
const SIZE = /\b(toy|tiny|small|medium|large|giant)\b[^.]{0,30}?\b(dog|cat|hound|breed|terrier)s?\b/i;
const ENERGY: [Energy, RegExp][] = [
  ['high', /\b(highly active|very active|high[- ]energy|energetic|athletic)\b/i],
  ['moderate', /\bmoderate (exercise|energy|activity)\b/i],
  ['low', /\b(calm|laid[- ]back|low[- ]activity|low[- ]energy)\b/i],
];
const sizeOf = (word: string): Size => (/toy|tiny|small/i.test(word) ? 'small' : (word.toLowerCase() as Size));

function findSize(text: string, source: string): Fact<Size> | undefined {
  for (const s of sentences(text)) { const m = s.match(SIZE); if (m) return { value: sizeOf(m[1]), source, quote: s }; }
}
function findEnergy(text: string, source: string): Fact<Energy> | undefined {
  for (const s of sentences(text)) for (const [value, re] of ENERGY) if (re.test(s)) return { value, source, quote: s };
}

function build(): BreedEntry[] {
  const lib = PET_LIBRARY_DATA.filter(e => e.category === 'Dogs' || e.category === 'Cats');
  const libNotes = (e: (typeof lib)[number]) => [
    { label: 'Temperament', text: e.details.temperament, source: SOURCE_LIBRARY },
    { label: 'Looks', text: e.details.physicalCharacteristics, source: SOURCE_LIBRARY },
    { label: 'Care', text: e.details.careRequirements, source: SOURCE_LIBRARY },
    { label: 'History', text: e.details.history, source: SOURCE_LIBRARY },
  ];
  const out: BreedEntry[] = BREEDS.map(b => {
    const l = lib.find(e => e.name === b.name);
    const own = `${b.eating} ${b.living}`;
    const needs: BreedEntry['needs'] = NEED_FROM_HEALTH.flatMap(([id, re]) => {
      const hit = b.predispositions.find(p => re.test(p));
      return hit ? [{ id, because: `Health notes: ${hit}` }] : [];
    });
    if (b.coat === 'long' || b.coat === 'silky') needs.unshift({ id: 'grooming', because: `A ${b.coat} coat needs daily combing` });
    return {
      id: b.id, name: b.name, species: b.species as 'dog' | 'cat', recognised: true,
      coat: { value: b.coat, source: SOURCE_BREED },
      size: findSize(own, SOURCE_BREED) ?? (l && findSize(l.details.physicalCharacteristics, SOURCE_LIBRARY)),
      energy: findEnergy(own, SOURCE_BREED) ?? (l && findEnergy(l.details.careRequirements, SOURCE_LIBRARY)),
      lifespan: { value: b.lifespan, source: SOURCE_BREED },
      health: { value: b.predispositions, source: SOURCE_BREED },
      needs,
      notes: [{ label: 'Eating', text: b.eating, source: SOURCE_BREED }, { label: 'Living', text: b.living, source: SOURCE_BREED }, ...(l ? libNotes(l) : [])],
    };
  });
  for (const l of lib) {
    if (out.some(b => b.name === l.name)) continue;
    const groom = sentences(l.details.careRequirements).find(s => /daily brush|matting|professional groom/i.test(s));
    out.push({
      id: l.name.toLowerCase().replace(/[^a-z]+/g, '_'), name: l.name, species: l.category === 'Dogs' ? 'dog' : 'cat', recognised: false,
      size: findSize(l.details.physicalCharacteristics, SOURCE_LIBRARY),
      energy: findEnergy(l.details.careRequirements, SOURCE_LIBRARY),
      needs: groom ? [{ id: 'grooming', because: groom }] : [],
      notes: libNotes(l),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export const BREED_ENTRIES: BreedEntry[] = build();

export interface BreedFilter { q?: string; species?: 'dog' | 'cat'; size?: Size; coat?: CoatType; energy?: Energy; need?: NeedId }

export function filterBreeds(f: BreedFilter, list = BREED_ENTRIES): BreedEntry[] {
  const q = f.q?.trim().toLowerCase();
  return list.filter(b => (!q || b.name.toLowerCase().includes(q))
    && (!f.species || b.species === f.species) && (!f.size || b.size?.value === f.size) && (!f.coat || b.coat?.value === f.coat)
    && (!f.energy || b.energy?.value === f.energy) && (!f.need || b.needs.some(n => n.id === f.need)));
}

const years = (s?: string) => s?.match(/\d+/g)?.map(Number);

/** Breeds most like `id`, from the facts both have in the notes, each with the reasons in words. Same species only. */
export function similarBreeds(id: string, k = 5, list = BREED_ENTRIES): { breed: BreedEntry; reasons: string[] }[] {
  const me = list.find(b => b.id === id);
  if (!me) return [];
  return list.filter(b => b.id !== me.id && b.species === me.species).map(b => {
    const reasons: string[] = [];
    let score = 0;
    if (me.coat && b.coat?.value === me.coat.value) { score += 2; reasons.push(`${me.coat.value} coat`); }
    if (me.size && b.size?.value === me.size.value) { score += 2; reasons.push(`${me.size.value} size`); }
    if (me.energy && b.energy?.value === me.energy.value) { score += 1; reasons.push(`${me.energy.value} energy`); }
    const shared = me.needs.filter(n => b.needs.some(m => m.id === n.id)).map(n => NEED_LABEL[n.id].toLowerCase());
    if (shared.length) { score += shared.length; reasons.push(`both need ${shared.join(', ')}`); }
    const [a1, a2] = years(me.lifespan?.value) ?? [], [b1, b2] = years(b.lifespan?.value) ?? [];
    if (a1 && b1 && Math.max(a1, b1) <= Math.min(a2 ?? a1, b2 ?? b1)) { score += 1; reasons.push('similar lifespan'); }
    return { breed: b, reasons, score };
  }).filter(r => r.score > 0).sort((a, b) => b.score - a.score || a.breed.name.localeCompare(b.breed.name)).slice(0, k)
    .map(({ breed, reasons }) => ({ breed, reasons }));
}
