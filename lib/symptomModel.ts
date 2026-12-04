// Offline symptom triage: TF-IDF + logistic regression (trained in ml/train_symptoms.py) + red-flag rules.
// Pure TS with no imports beyond types, so `npm run check` can run it under plain node.
import { UrgencyLevel } from '../types.ts';
import type { AnalysisResult, Prediction } from '../types.ts';

export interface SymptomModel {
  classes: string[];
  vocab: Record<string, number>;
  idf: number[];
  coef: number[][];
  intercept: number[];
}

export const UNSURE_BELOW = 0.4;
export const DISCLAIMER =
  'This is an automated, offline estimate and not a substitute for professional veterinary advice. Please consult a licensed veterinarian for any health concerns.';

// Same tokens as scikit-learn's default token_pattern (?u)\b\w\w+\b, lower-cased, plus bigrams.
export function tokenize(text: string): string[] {
  const toks = text.toLowerCase().match(/[\p{L}\p{M}\p{N}_]{2,}/gu) ?? [];
  const grams = [...toks];
  for (let i = 0; i + 1 < toks.length; i++) grams.push(`${toks[i]} ${toks[i + 1]}`);
  return grams;
}

export function classify(model: SymptomModel, text: string): Prediction[] {
  const tf = new Map<number, number>();
  for (const g of tokenize(text)) {
    const j = model.vocab[g];
    if (j !== undefined) tf.set(j, (tf.get(j) ?? 0) + 1);
  }
  const x = new Map<number, number>();
  let norm = 0;
  for (const [j, c] of tf) {
    const v = (1 + Math.log(c)) * model.idf[j]; // sublinear tf * idf
    x.set(j, v);
    norm += v * v;
  }
  norm = Math.sqrt(norm) || 1;
  const logits = model.coef.map((row, k) => {
    let z = model.intercept[k];
    for (const [j, v] of x) z += row[j] * (v / norm);
    return z;
  });
  const m = Math.max(...logits);
  const e = logits.map(z => Math.exp(z - m));
  const s = e.reduce((a, b) => a + b, 0);
  return model.classes.map((label, k) => ({ label, prob: e[k] / s })).sort((a, b) => b.prob - a.prob);
}

// ponytail: keyword rules, no negation handling ("not bleeding" still matches "bleeding" rules).
// Over-triaging is the safe failure mode here; a proper fix is a trained urgency model.
const RED_FLAGS: [string, RegExp][] = [
  ['Breathing difficulty', /\b(can'?t|cannot|not|trouble|difficult\w*|struggl\w*|labou?red|hard time|problems?)\s+(\w+\s+)?breath|gasping|chok(e|es|ing)\b|blue (gums|tongue)|(pale|white|grey|gray) gums/],
  ['Seizure', /seiz|convuls|fitting\b/],
  ['Possible toxin ingestion', /\b(ate|eaten|eat|swallow\w*|ingest\w*|licked|got into|chewed|drank)\b.{0,40}\b(chocolate|xylitol|grapes?|raisins?|antifreeze|rat poison|rodenticide|poison\w*|ibuprofen|paracetamol|acetaminophen|tylenol|advil|aspirin|lil(y|ies)|onions?|garlic|medications?|pills?|bleach|insecticide|slug bait|cannabis|marijuana|weed)|\bpoison/],
  ['Possible bloat (GDV)', /\bbloat|swollen (belly|abdomen|stomach)|distended|retch\w* (but|without)|dry heav|trying to (vomit|throw up) but/],
  ['Heavy bleeding', /(heavy|severe|profuse\w*|lots of|a lot of|uncontrolled)\s+bleed|bleed\w* (heavily|profusely|a lot|won'?t stop|wont stop|non ?stop)|won'?t stop bleeding|blood (everywhere|pouring|spurting)/],
  ['Collapse / unresponsive', /collaps|unconscious|unresponsive|passed out|faint(ed|ing)|can'?t (stand|get up)|unable to (stand|get up)/],
  ['Unable to urinate', /\b(can'?t|cannot|unable to|not able to|straining to|trying to)\s+(pee|urinate|wee)|no urine|not (peeing|urinating)|straining in (the )?litter/],
  ['Major trauma', /hit by (a )?(car|vehicle|truck)|fell (from|off) (a )?(balcony|window|roof|height)|attacked by/],
  ['Heatstroke', /heat ?stroke|overheat/],
  ['Vomiting blood', /vomit\w* (up )?blood|blood in (the |his |her )?vomit/],
  ['Snake bite', /snake ?bite|bitten by a snake/],
];

const YELLOW_FLAGS: [string, RegExp][] = [
  ['Blood in stool or urine', /blood\w* (in (the |his |her )?)?(stool|poop|urine|pee|diarrh)|bloody (stool|poop|diarrh|urine)/],
  ['Not eating', /not eating|won'?t eat|refus\w* (to eat|food)|stopped eating|no appetite|loss of appetite/],
  ['Lethargy', /letharg|no energy|very tired|weak\b|weakness/],
  ['Repeated vomiting or diarrhoea', /(vomit\w*|throw\w* up|diarrh\w*).{0,30}(several|multiple|repeated\w*|many|again and again|all day|\d+ times)/],
  ['Lasting more than a day', /\b(\d+|two|three|four|five|several|few) (days|weeks)|for a week|since (yesterday|last week)|over 24 ?h/],
  ['Pain', /\bpain|crying|yelp|whimper|hurts?\b/],
  ['Limping or swelling', /limp|swell|swollen|lump/],
  ['Very young or old pet', /\bpupp(y|ies)|kitten|senior|elderly|very old/],
  ['Fever', /fever|hot to the touch/],
];

export function findRedFlags(text: string): string[] {
  const t = text.toLowerCase();
  return RED_FLAGS.filter(([, re]) => re.test(t)).map(([name]) => name);
}

function findYellowFlags(text: string): string[] {
  const t = text.toLowerCase();
  return YELLOW_FLAGS.filter(([, re]) => re.test(t)).map(([name]) => name);
}

const CARE: Record<string, { base: UrgencyLevel; recs: string; why: string }> = {
  'Skin Irritations': {
    base: UrgencyLevel.HomeCare,
    recs: '- Stop the licking/scratching (a cone or a soft T-shirt helps).\n- Check the coat closely for fleas or flea dirt.\n- Keep the area clean and dry; don\'t use human creams, tea tree or essential oils.\n- See a vet if there are open sores, the area spreads, smells, or it lasts more than a week.',
    why: 'Itchy, red or flaky skin is most often caused by allergies (food or environmental), fleas, or a secondary bacterial/yeast infection.',
  },
  'Digestive Issues': {
    base: UrgencyLevel.HomeCare,
    recs: '- Offer small amounts of fresh water often.\n- For adult dogs/cats, a short food break (a few hours) and then small bland meals (plain boiled chicken and rice for dogs) can help. Do not fast puppies, kittens or tiny breeds.\n- Note how often it happens and what comes out.\n- See a vet if there is blood, repeated vomiting, it lasts over 24 hours, or your pet becomes lethargic.',
    why: 'Vomiting, diarrhoea or a reduced appetite are commonly caused by eating something unusual, a sudden diet change, stress, or infection. Most mild cases settle within a day.',
  },
  Parasites: {
    base: UrgencyLevel.VetVisitSoon,
    recs: '- Book a routine vet visit to confirm the parasite and get a species-appropriate treatment.\n- Never use dog flea products on cats (permethrin is toxic to cats).\n- Wash bedding hot and vacuum; treat every pet in the household.\n- Bring a stool sample if you have seen worms.',
    why: 'Scratching, scooting, visible worms or "rice grains", or flea dirt suggest fleas, ticks, mites or intestinal worms. Treatment needs the right product and dose for your pet\'s species and weight.',
  },
  'Ear Infections': {
    base: UrgencyLevel.VetVisitSoon,
    recs: '- Book a vet visit: ear infections need an exam to choose the right drops (and to check the eardrum).\n- Don\'t push cotton buds into the ear canal or use home remedies like vinegar or peroxide.\n- Keep ears dry after baths or swimming.',
    why: 'Head shaking, scratching at the ear, odour, redness or discharge usually mean an outer-ear infection (bacteria or yeast), often linked to allergies, moisture or ear mites.',
  },
  'Mobility Problems': {
    base: UrgencyLevel.VetVisitSoon,
    recs: '- Restrict activity: short leash walks only, no jumping or stairs.\n- Never give human painkillers (ibuprofen, paracetamol and aspirin can be toxic).\n- Provide soft bedding and non-slip flooring.\n- See a vet, sooner if your pet can\'t bear weight or is in obvious pain.',
    why: 'Limping, stiffness or reluctance to move can come from soft-tissue injury, joint disease such as arthritis or hip/elbow dysplasia, or back problems.',
  },
};

const RANK = { [UrgencyLevel.HomeCare]: 0, [UrgencyLevel.VetVisitSoon]: 1, [UrgencyLevel.Emergency]: 2 };
const max = (a: UrgencyLevel, b: UrgencyLevel) => (RANK[a] >= RANK[b] ? a : b);
const pct = (p: number) => `${Math.round(p * 100)}%`;

export function triage(model: SymptomModel, text: string): { result: AnalysisResult; predictions: Prediction[] } {
  const predictions = classify(model, text);
  const top = predictions[0];
  const confident = top.prob >= UNSURE_BELOW;
  const red = findRedFlags(text);
  const yellow = findYellowFlags(text);

  let urgency: UrgencyLevel = confident ? CARE[top.label].base : UrgencyLevel.VetVisitSoon;
  if (yellow.length) urgency = max(urgency, UrgencyLevel.VetVisitSoon);
  if (red.length) urgency = UrgencyLevel.Emergency;

  // 2-3 items, like the original schema: red flags first, then the top conditions (3rd only if >= 15%)
  const conditions = predictions.slice(0, 3).filter((p, i) => i < 2 || p.prob >= 0.15).map(p => `${p.label} (${pct(p.prob)} match)`);
  if (!confident) conditions[0] = `Unclear - closest: ${conditions[0]}`;
  const possibleIssues = [...red.map(r => `Red flag: ${r}`), ...conditions].slice(0, 3);

  const recs: string[] = [];
  if (red.length) recs.push(`EMERGENCY: ${red.join(', ')}. Contact a vet or emergency animal hospital now. If a toxin is involved, bring the packaging and call a pet poison helpline on the way.`);
  // With a red flag, skip home-care tips (e.g. a food break) that could delay getting to a vet.
  if (red.length) recs.push('- Don\'t give food, medicines or home remedies and don\'t induce vomiting unless a vet tells you to.\n- Keep your pet calm and still while you travel (for heatstroke, cool with tepid water on the way).');
  else if (confident) recs.push(CARE[top.label].recs);
  else recs.push('- The description doesn\'t clearly match the five problem areas this offline model knows, so err on the side of caution and ask a vet.\n- Note when it started, what changed, and whether it is getting worse.');

  const explanation = [
    confident ? CARE[top.label].why : '',
    `How this was decided: a text classifier trained on 2,000 example descriptions (skin irritations, digestive issues, parasites, ear infections, mobility problems) scored your description; top match ${top.label} at ${pct(top.prob)}.`,
    yellow.length ? `Warning signs noticed: ${yellow.join(', ')}.` : '',
    red.length ? `Emergency rules triggered by: ${red.join(', ')}.` : '',
  ].filter(Boolean).join('\n\n');

  return {
    result: { possibleIssues, urgencyLevel: urgency, recommendations: recs.join('\n\n'), detailedExplanation: explanation, disclaimer: DISCLAIMER },
    predictions,
  };
}
