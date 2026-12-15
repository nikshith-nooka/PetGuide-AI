// Care guides library: the built-in care notes (data/vetKnowledge.ts) grouped by topic, with a species filter and
// links to related care-plan areas. Pure, tested in scripts/check.ts.
import { VET_KNOWLEDGE, type KnowledgeDoc } from '../data/vetKnowledge.ts';
import { docSpecies, terms } from './retrieval.ts';
import type { Area } from './carePlan.ts';

export type GuideTopic = 'nutrition' | 'grooming' | 'dental' | 'parasites' | 'vaccinations' | 'behaviour' | 'senior' | 'first-aid' | 'everyday';
export const TOPIC_LABEL: Record<GuideTopic, string> = {
  nutrition: 'Nutrition', grooming: 'Grooming', dental: 'Dental', parasites: 'Parasites', vaccinations: 'Vaccinations',
  behaviour: 'Behaviour', senior: 'Senior care', 'first-aid': 'First aid', everyday: 'Everyday care',
};
// First match wins, by the note's title.
const BY_TITLE: [GuideTopic, RegExp][] = [
  ['first-aid', /emergency|first-aid|toxic|heatstroke|vomiting|coughing|cold weather/i],
  ['nutrition', /feeding|food|overweight|water/i],
  ['dental', /dental/i],
  ['grooming', /nail|bath|brush|ear cleaning|itchy skin/i],
  ['parasites', /flea|worm|heartworm/i],
  ['vaccinations', /vaccin/i],
  ['behaviour', /training|crate|leash|anxiety|litter|scratching|introducing/i],
  ['senior', /senior/i],
];
// Care-plan areas a topic's notes back up (lib/carePlan.ts cites these notes).
const PLAN_AREAS: Partial<Record<GuideTopic, Area[]>> = {
  nutrition: ['weight'], grooming: ['grooming'], dental: ['dental'], parasites: ['parasites'], vaccinations: ['vaccines'], senior: ['checkups'], everyday: ['exercise', 'checkups'],
};

export interface Guide { doc: KnowledgeDoc; topic: GuideTopic; species?: 'dog' | 'cat' | 'other'; planAreas: Area[] }

export const GUIDES: Guide[] = VET_KNOWLEDGE.map((doc, i) => {
  const topic = BY_TITLE.find(([, re]) => re.test(doc.topic))?.[0] ?? 'everyday';
  return { doc, topic, species: docSpecies[i], planAreas: PLAN_AREAS[topic] ?? [] };
});

/** Guides for a topic and species (notes about any pet always show), matching every search word. */
export function findGuides({ q, topic, species }: { q?: string; topic?: GuideTopic; species?: 'dog' | 'cat' | 'other' }, list = GUIDES): Guide[] {
  const want = terms(q ?? '');
  return list.filter(g => (!topic || g.topic === topic) && (!species || !g.species || g.species === species)
    && (!want.length || want.every(w => terms(`${g.doc.topic} ${g.doc.keywords} ${g.doc.text}`).some(t => t.startsWith(w)))));
}

/** A question to open the vet assistant with, so it lands on this note. */
export const askAbout = (g: Guide) => `Tell me about ${g.doc.topic.toLowerCase()}`;
