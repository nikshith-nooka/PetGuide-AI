// BM25 retrieval over the local knowledge base - the offline "Virtual Vet" answers with the best passage.
// Measured on ml/eval/assistant_questions.json by scripts/eval_retrieval.ts.
import { VET_KNOWLEDGE, type KnowledgeDoc } from '../data/vetKnowledge.ts';
import { APP_HELP } from '../data/appHelp.ts';

const STOP = new Set('a an and are as at be but by can do does for from has have how i if in is it its my of on or should so that the their there this to was what when which who why will with you your me we our he she his her they them much many often pet pets'.split(' '));

// ponytail: crude suffix stemming; swap for a Porter stemmer if recall on plurals/tenses is poor
const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);

export function terms(text: string): string[] {
  const words: string[] = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.filter(w => w.length > 1 && !STOP.has(w)).map(stem);
}

// Everyday words owners type, mapped to the words the care notes use. Keys and values go through terms().
const SYNONYMS: Record<string, string> = {
  chubby: 'overweight weight loss', fat: 'overweight weight loss', obese: 'overweight weight loss', heavy: 'overweight',
  old: 'senior elderly', older: 'senior elderly', aging: 'senior', ageing: 'senior',
  threw: 'vomit', puke: 'vomit', puking: 'vomit', sick: 'vomit', upset: 'vomit diarrhoea',
  poo: 'stool', poop: 'stool', runny: 'diarrhoea',
  jabs: 'vaccine vaccination', shots: 'vaccine vaccination', booster: 'vaccine',
  active: 'exercise play', bored: 'exercise play', energy: 'exercise',
  stinky: 'bad smell', smelly: 'bad smell',
  hot: 'heat heatstroke', summer: 'heat', warm: 'heat',
  carsick: 'motion sickness travel', plane: 'flight travel',
  claws: 'nails', bum: 'bottom scooting', butt: 'bottom scooting',
  kibble: 'food', chow: 'food',
  cries: 'whining', crying: 'whining',
  asap: 'emergency immediately', urgently: 'emergency', urgent: 'emergency',
  wee: 'urinating', pee: 'urinating', peeing: 'urinating',
  desex: 'neuter', fixed: 'neuter',
};
const SYN = new Map(Object.entries(SYNONYMS).map(([k, v]) => [stem(k), terms(v)]));

const K1 = 1.5;
const B = 0.75;

/** A BM25 index over a list of notes; `rank` scores a query against every note (with `boost` per note index). */
function index(docs: KnowledgeDoc[]) {
  // topic counted twice: a match in the title is stronger evidence
  const docTerms = docs.map(d => terms(`${d.topic} ${d.topic} ${d.keywords} ${d.text}`));
  const avgLen = docTerms.reduce((s, t) => s + t.length, 0) / docTerms.length;
  const df = new Map<string, number>();
  for (const t of docTerms) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = (w: string) => Math.log(1 + (docTerms.length - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));
  /** BM25 with owner-word synonyms (at half weight). */
  return (query: string, k: number, boost: (i: number) => number = () => 1): { doc: KnowledgeDoc; score: number }[] => {
    const own = [...new Set(terms(query))];
    const weights = new Map(own.map(w => [w, 1]));
    for (const w of own) for (const s of SYN.get(w) ?? []) if (!weights.has(s)) weights.set(s, 0.5);
    return docTerms
      .map((t, i) => {
        let score = 0;
        for (const [w, wt] of weights) {
          const f = t.filter(x => x === w).length;
          if (f) score += wt * idf(w) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * t.length) / avgLen)));
        }
        return { doc: docs[i], score: score * boost(i) };
      })
      .filter(r => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, k);
  };
}

const rankVet = index(VET_KNOWLEDGE);
const rankHelp = index(APP_HELP);

// Which animal a note is about, from its title: 'dog', 'cat', 'other' (rabbits, birds...) or undefined (any pet).
export const docSpecies = VET_KNOWLEDGE.map(d =>
  /\b(dogs?|pupp(y|ies)|heartworm|leash|house training|crate)\b/i.test(d.topic) ? 'dog'
    : /\b(cats?|kittens?|litter|scratching)\b/i.test(d.topic) ? 'cat'
      : /rabbit|bird|small mammal|fish|reptile/i.test(d.topic) ? 'other' : undefined);

export interface SearchOptions { species?: 'dog' | 'cat' | 'other' }

/** The care notes for a question. With the pet's species, notes about another animal rank lower. */
export function search(query: string, k = 3, { species }: SearchOptions = {}): { doc: KnowledgeDoc; score: number }[] {
  return rankVet(query, k, i => {
    const ds = docSpecies[i];
    return species && ds && ds !== species ? (species === 'other' ? 0.8 : 0.6) : 1;
  });
}

/** Questions about PetGuide itself (data/appHelp.ts): the best passage, or none when nothing fits. */
export const HELP_MIN_SCORE = 2.5;
export function searchHelp(query: string) {
  const [best] = rankHelp(query, 1);
  return best && best.score >= HELP_MIN_SCORE ? best.doc : undefined;
}

export const MIN_SCORE = 4.0; // below this the best passage is usually unrelated
export const TOPICS = VET_KNOWLEDGE.map(d => d.topic);
