// BM25 retrieval over the local knowledge base - the offline "Virtual Vet" answers with the best passage.
import { VET_KNOWLEDGE, type KnowledgeDoc } from '../data/vetKnowledge.ts';

const STOP = new Set('a an and are as at be but by can do does for from has have how i if in is it its my of on or should so that the their there this to was what when which who why will with you your me we our he she his her they them much many often pet pets'.split(' '));

// ponytail: crude suffix stemming; swap for a Porter stemmer if recall on plurals/tenses is poor
const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);

export function terms(text: string): string[] {
  const words: string[] = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.filter(w => w.length > 1 && !STOP.has(w)).map(stem);
}

const K1 = 1.5;
const B = 0.75;
// topic counted twice: a match in the title is stronger evidence
const docTerms = VET_KNOWLEDGE.map(d => terms(`${d.topic} ${d.topic} ${d.keywords} ${d.text}`));
const avgLen = docTerms.reduce((s, t) => s + t.length, 0) / docTerms.length;
const df = new Map<string, number>();
for (const t of docTerms) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1);
const idf = (w: string) => Math.log(1 + (docTerms.length - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));

export function search(query: string, k = 3): { doc: KnowledgeDoc; score: number }[] {
  const q = [...new Set(terms(query))];
  return docTerms
    .map((t, i) => {
      let score = 0;
      for (const w of q) {
        const f = t.filter(x => x === w).length;
        if (f) score += idf(w) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * t.length) / avgLen)));
      }
      return { doc: VET_KNOWLEDGE[i], score };
    })
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

export const MIN_SCORE = 4.0; // below this the best passage is usually unrelated
export const TOPICS = VET_KNOWLEDGE.map(d => d.topic);
