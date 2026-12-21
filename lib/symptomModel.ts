// Offline symptom triage: TF-IDF + logistic regression (trained in ml/train_symptoms.py) + red-flag rules.
// Pure TS with no imports beyond types, so `npm run check` can run it under plain node.
import { UrgencyLevel } from '../types.ts';
import type { AnalysisResult, Prediction } from '../types.ts';

// Two model formats, both exported by ml/train_symptoms.py; the JSON's `type` says which.
// v1 (symptoms.json): word TF-IDF + logistic regression.
// v2 (symptoms_v2.json): word TF-IDF and char_wb TF-IDF, each L2-normalised separately, + a linear SVM,
// probabilities from softmax(score / temperature). Reference maths: text_scores() in ml/evaluate.py.
interface Tfidf { vocab: Record<string, number>; idf: number[] }
export interface SymptomModelV1 extends Tfidf {
  type?: 'tfidf-logreg';
  classes: string[];
  coef: number[][];
  intercept: number[];
  temperature?: number;
}
export interface SymptomModelV2 {
  type: 'tfidf-wordchar-svm';
  classes: string[];
  word: Tfidf;
  char: Tfidf & { ngram_range: [number, number] };
  coef_word: number[][];
  coef_char: number[][];
  intercept: number[];
  temperature?: number;
}
export type SymptomModel = SymptomModelV1 | SymptomModelV2;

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

/** scikit-learn analyzer='char_wb': collapse whitespace, split into words, pad each with one space either side,
 *  emit its n-grams for n in [lo, hi]; a padded word no longer than n is emitted once (and stops). */
export function charWbNgrams(text: string, lo = 2, hi = 5): string[] {
  const out: string[] = [];
  for (const word of text.toLowerCase().replace(/\s\s+/g, ' ').split(/\s+/).filter(Boolean)) {
    const w = [...` ${word} `]; // code points, like Python's len()
    for (let n = lo; n <= hi; n++) {
      if (w.length <= n) { out.push(w.join('')); break; }
      for (let i = 0; i + n <= w.length; i++) out.push(w.slice(i, i + n).join(''));
    }
  }
  return out;
}

/** Sparse sublinear-tf * idf vector, L2-normalised. */
function tfidf(grams: string[], { vocab, idf }: Tfidf): Map<number, number> {
  const tf = new Map<number, number>();
  for (const g of grams) {
    const j = vocab[g];
    if (j !== undefined) tf.set(j, (tf.get(j) ?? 0) + 1);
  }
  let norm = 0;
  for (const [j, c] of tf) { const v = (1 + Math.log(c)) * idf[j]; tf.set(j, v); norm += v * v; }
  norm = Math.sqrt(norm) || 1;
  for (const [j, v] of tf) tf.set(j, v / norm);
  return tf;
}
const dot = (row: number[], x: Map<number, number>) => { let z = 0; for (const [j, v] of x) z += row[j] * v; return z; };

/** Raw class scores (before temperature and softmax). */
export function scores(model: SymptomModel, text: string): number[] {
  if (model.type === 'tfidf-wordchar-svm') {
    const xw = tfidf(tokenize(text), model.word);
    const xc = tfidf(charWbNgrams(text, ...model.char.ngram_range), model.char);
    return model.intercept.map((b, k) => b + dot(model.coef_word[k], xw) + dot(model.coef_char[k], xc));
  }
  const x = tfidf(tokenize(text), model);
  return model.intercept.map((b, k) => b + dot(model.coef[k], x));
}

export function classify(model: SymptomModel, text: string): Prediction[] {
  const t = model.temperature ?? 1;
  const z = scores(model, text).map(v => v / t);
  const m = Math.max(...z);
  const e = z.map(v => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return model.classes.map((label, k) => ({ label, prob: e[k] / s })).sort((a, b) => b.prob - a.prob);
}

/** Fetches symptoms_v2.json when it's deployed, else the v1 model. */
export async function loadSymptomModel(base = '/'): Promise<SymptomModel> {
  for (const name of ['symptoms_v2', 'symptoms']) {
    const r = await fetch(`${base}models/${name}.json`).catch(() => null);
    // Vite's dev server answers unknown paths with index.html, so check it's JSON.
    if (r?.ok && r.headers.get('content-type')?.includes('json')) return r.json();
  }
  throw new Error('No symptom model found');
}

// ponytail: keyword rules; a proper fix is a trained urgency model. Over-triaging is the safe failure mode.
// Negation is handled narrowly (see NEGATED below), so a missed negation over-triages, never under-triages.
// Every pattern from the first version is kept; later additions only widen what counts as an emergency
// (measured on ml/eval/triage_cases.json by scripts/eval_triage.ts).
const RED_FLAGS: [string, RegExp][] = [
  ['Breathing difficulty', /\b(can'?t|cannot|not|(is|was|does|did|has|have|are)n'?t|trouble|difficult\w*|struggl\w*|labou?red|hard time|problems?|barely)\s+(\w+\s+)?breath|gasping|chok(e|es|ing)\b|blue (gums|tongue)|(pale|white|grey|gray|purple) gums|gums (are |look |looked |have gone |went |turned )?(\w+ )?(blue|pale|white|grey|gray|purple)|breath\w* (is |sounds? )?labou?red|neck (stretched|extended) out|can'?t catch (his|her|its|their|a) breath|wheez\w* (badly|heavily|a lot)|breath\w* with (his|her|its|their|the) mouth open|open[- ]mouth\w* breath|sides (are )?heaving|breath\w* (very )?(fast|hard|rapid\w*)( and (fast|hard))? (while|when|at) rest|breath\w* (sounds? )?(strange\w*|odd\w*|noisy|noisily|weird\w*)|pink froth|(throat|face|muzzle|tongue) (\w+ )?swell\w*.{0,40}(breath|gasp)|(cat|kitten).{0,40}panting|panting like a dog|stop(s|ped)? breath|no longer breath|(purple|grey|gray) tongue|(tongue|lips) (is |are |looks? |looked |has gone |have gone |went |turn(ed|ing) )?(\w+ )?(blue|purple|grey|gray)|(hardly|barely|not|isn'?t) (taking |getting )?(a |any |enough )?(breath|air)|\bno breaths?\b|(trouble|struggl\w*|hard time|difficulty|can'?t) (to )?get(ting)? (any |enough )?air|(turn(ed|ing)|gone|going|went) blue|fight\w* (for|to) (\w+ )?breath|(stuck|lodged|caught) in (his|her|its|their|the) throat/],
  ['Seizure', /seiz|convuls|fitting\b|\b(had|having|has) (a )?fits?\b|jerking|foaming at the mouth|paddling|(shak|trembl|twitch)\w* uncontrollabl|uncontrollabl\w* (shak|trembl|twitch)/],
  ['Possible toxin ingestion', /\b(ate|eaten|eat\w*|swallow\w*|ingest\w*|lick\w*|got into|chew\w*|drank|drink\w*|scoff\w*|nibbl\w*|munch\w*|gobbl\w*)\b.{0,40}\b(chocolate|xylitol|sugar[- ]?free|grapes?|raisins?|sultanas?|macadamia|antifreeze|rat (poison|bait)|bait|rodenticide|poison\w*|ibuprofen|paracetamol|acetaminophen|tylenol|advil|aspirin|lil(y|ies)|onions?|garlic|glue|medications?|medicines?|pills?|tablets?|bleach|insecticide|slug (bait|pellets?)|cannabis|marijuana|weed|edibles|coolant|cleaners?|disinfectant|cleaning products?|mou?ldy|detergent|caustic|batter(y|ies)|essential oils?|tea tree)|\bpoison|rat bait|rodenticide|slug (bait|pellets?)|antifreeze|permethrin|dog (flea|tick) (drops|treatment|spot[- ]on|product)\w*.{0,20}\bcat/],
  ['Possible bloat (GDV)', /\bbloat|swollen (belly|abdomen|stomach|tummy)|(belly|abdomen|stomach|tummy) (is |looks |got )?(\w+ )?(swollen|tight|hard|distended|bigger|blew up|blown up)|distended|retch\w* (but|without|with nothing)|dry heav|trying to (vomit|throw up|be sick) but|(belly|abdomen|stomach|tummy) (is |looks )?(huge|enormous|ballooned)|keeps trying to (vomit|throw up|be sick)/],
  ['Heavy bleeding', /(heavy|severe|profuse\w*|lots of|a lot of|uncontrolled)\s+bleed|bleed\w* (heavily|profusely|a lot|won'?t stop|wont stop|non ?stop)|won'?t stop bleeding|blood (everywhere|pouring|spurting|gushing)|blood (is |keeps )?(pouring|spurting|gushing)|bleed\w* .{0,20}even with pressure|bleed\w*,?( and| but)?( it| he| she)?( just)? (won'?t|will not|doesn'?t|does not|hasn'?t|has not|isn'?t|is not|can'?t) (\w+ )?stop|(won'?t|will not|hasn'?t|has not|doesn'?t|does not) stop(ped)? bleeding|(lots?|loads) of blood|(bleed|blood)\w*.{0,40}(can'?t|cannot) (get it to )?stop|blood (is )?(dripping|running|coming out) (fast|quickly)/],
  ['Collapse / unresponsive', /collaps|unconscious|unresponsive|passed out|faint(ed|ing)|can'?t (stand|get up)|unable to (stand|get up)|couldn'?t get up|won'?t respond|not respond\w*|(is|was|does|did|has)n'?t (\w+ )?respond\w*|(went|gone|goes) limp|\b(is|are|was|feels?|looks?|just|all|s) limp\b(?! (when|after|on))|(won'?t|will not|can'?t|cannot|doesn'?t|does not|isn'?t|not) (wake|waking)( (him|her|it|them))?( up)?\b(?! (me|us)\b)|((is|are|was)n'?t|not|stopped) moving(?! (much|well|as|around|properly|his|her|its|their|the)\b)|(can'?t|cannot|unable to) move(?! (much|well|as|around|properly|his|her|its|their|the)\b)|lifeless|(barely|hardly) (mov\w*|respond\w*|conscious)|(ice|stone)[- ]cold|keeps? falling over|\bfloppy\b(?! ears?)/],
  ['Unable to urinate', /\b(can'?t|cannot|unable to|not able to|straining to|trying to)\s+(pee|urinate|wee)|no urine|not (peeing|urinating)|straining in (the )?litter|litter (box|tray).{0,60}(strain\w*|nothing comes out|few drops)|strain\w*.{0,40}nothing comes out|only (a )?few drops of (pee|urine|wee)|(n'?t|\bnot) (been able to )?(peed?|urinated?|passed (any )?urine)\b(?! (in|on) (the|my|his|her) (house|bed|carpet|rug|floor|sofa|couch))|\bno (pee|urine|wee) (comes?|coming|came) out/],
  ['Major trauma', /hit by (an? )?(auto )?(car|vehicle|truck|van|bus|motorbike|motorcycle|scooter|bike|bicycle|auto|rickshaw|tractor|train|lorry)|(car|vehicle|truck|van|bus|motorbike|scooter|bike|rickshaw|tractor|train|lorry) (hit|struck|ran over)|(run|ran) over|fell (from|off|out of) .{0,25}(balcony|window|roof|height|floor)|attacked by|puncture wounds?|(car|vehicle|truck|van|bus|motorbike|scooter|bike|rickshaw|tractor|train|lorry) (clipped|knocked|rolled over)|(knocked down|clipped|struck) by (a )?(car|vehicle|truck|van|bus|motorbike|scooter|bike|rickshaw|tractor|train|lorry)|kicked by|dog attack|attacked (him|her|it|them|my)|washing machine|big hole in/],
  ['Heatstroke', /heat ?stroke|overheat|(left|locked|shut) in (a|the) (hot )?car|hot car|very hot.{0,30}(stumbl|wobbl|collaps|vomit)|(stumbl|wobbl|collaps|vomit)\w*.{0,40}very hot/],
  ['Vomiting blood', /vomit\w* (up )?blood|blood in (the |his |her )?vomit|coffee[- ]grounds?|(threw|throw\w*|thrown) up (a lot of |some )?(bright red |red )?blood/],
  ['Snake bite', /snake ?bite|bitten by a snake|\b(snake|cobra|krait|python|adder|viper|rattlesnake)\b.{0,20}\bbit|bit\w* by (a |an )?(snake|cobra|krait|python|adder|viper)/],
  ['Sudden paralysis', /can'?t use (his|her|its|their|the) (back|hind) legs|(back|hind) legs (are )?(\w+ )?(dragging|paralys\w*|cold)|paralys|(back|hind|rear) (end|legs?) (\w+ )?(stopped working|gave out|gave way|not working|don'?t work)/],
  ['Difficult birth', /(pushing|straining|contractions?|in labou?r).{0,40}(hours?|no (puppy|puppies|kitten|kittens))/],
  ['Eye out of its socket', /eye (has )?(popped|come|bulging|hanging) out|out of (the|its) socket|eye (is |has |was )?(popped|come|bulging|hanging|popping|coming) out/],
  ['Possible severe allergic reaction', /(stung|sting|bee|wasp|hornet|vaccin\w*|jab)\b.{0,60}(head|face|muzzle|throat|tongue|eyes?|lips?) .{0,20}swell|(stung|sting|bee|wasp|hornet|vaccin\w*|jab)\b.{0,60}swollen (face|muzzle|throat|tongue|eyes?|lips?)|(face|muzzle|throat|tongue|lips?) .{0,20}(swell|swollen).{0,60}(stung|sting|bee|wasp|hornet|vaccin|jab)/],
  ['Near-drowning or electric shock', /\bdrown|electrocut|electric shock|(chew\w*|bit|bitten) .{0,20}(live|electric\w*|power) (cable|cord|wire)|got a shock|chew\w* (through )?.{0,15}(cord|cable|wire)/],
  ['Rabbit or guinea pig not eating', /(rabbit|bunny|guinea ?pig)\b.{0,40}(n'?t|not|stopped|refus\w*) (been )?(eat|poo|touch)/],
  ['Very high temperature', /temperature (is |was |of |at )?(about |around )?(10[5-9]|11\d|4[1-4])\b/],
  ['Possible blockage', /swallow\w* (a |an |the |some )?(\w+ )?(sock|toy|string|corn ?cob|stone|bone|ball|hair ?tie|thread|hook|needle|magnets?|coins?)|\bate (a |an |the |some )?(piece of )?(string|sock|corn ?cob|toy|thread)|can'?t keep (water|anything|food) down|even water comes back up/],
];

const YOUNG_OR_OLD_TEXT = 'Very young or old pet';
const YELLOW_FLAGS: [string, RegExp][] = [
  ['Blood in stool or urine', /blood\w* (in (the |his |her )?)?(stool|poop|urine|pee|diarrh)|bloody (stool|poop|diarrh|urine)/],
  ['Not eating', /not eating|won'?t eat|refus\w* (to eat|food)|stopped eating|no appetite|loss of appetite/],
  ['Lethargy', /letharg|no energy|very tired|weak\b|weakness/],
  ['Repeated vomiting or diarrhoea', /(vomit\w*|throw\w* up|diarrh\w*).{0,30}(several|multiple|repeated\w*|many|again and again|all day|\d+ times)/],
  ['Lasting more than a day', /\b(\d+|two|three|four|five|several|few) (days|weeks)|for a week|since (yesterday|last week)|over 24 ?h/],
  ['Pain', /\bpain|crying|yelp|whimper|hurts?\b/],
  ['Limping or swelling', /limp|swell|swollen|lump/],
  [YOUNG_OR_OLD_TEXT, /\bpupp(y|ies)|kitten|senior|elderly|very old/],
  ['Fever', /fever|hot to the touch/],
  // A torn or broken nail usually needs a vet to trim or treat it, even once the bleeding has stopped.
  ['Torn or broken nail', /\b(torn|broken|ripped|split|cracked|snapped)\s+(\w+\s+)?(nail|claw|dewclaw)s?\b|\b(nail|claw|dewclaw)s?\s+(is |was |has |got )?(been )?(torn|broken|ripped|split|snapped)/],
];

// A warning sign the owner rules out in so many words ("not bleeding heavily", "hasn't had a seizure", "no signs of
// bloat") doesn't count. Only a negation word straight before the match, with at most three filler words between,
// rules it out. Anything less certain still escalates: "not sure if he ate chocolate", "no longer bleeding heavily",
// "isn't eating and can't stand", and negations that are part of the sign itself ("not breathing", "can't pee").
const NEGATED = /\b(no|not|never|without|(is|was|has|have|had|did|does|do|are|were)n'?t)\s+((a|an|any|the|is|was|are|been|be|has|have|had|having|signs?|of|obvious|visible|his|her|its|their|really|actually)\s+){0,3}$/;

/** Each red flag found, and the ones the owner explicitly ruled out (matched, but every match negated). */
export function checkRedFlags(text: string): { flags: string[]; ruledOut: string[] } {
  const t = text.toLowerCase().replace(/[\u2018\u2019]/g, "'");
  const flags: string[] = [], ruledOut: string[] = [];
  for (const [name, re] of RED_FLAGS) {
    const g = new RegExp(re.source, 'g');
    let seen = false, kept = false;
    for (let m = g.exec(t); m && !kept; m = g.exec(t)) {
      seen = true;
      if (!NEGATED.test(t.slice(0, m.index))) kept = true;
      else g.lastIndex = m.index + 1; // a later mention may not be negated ("didn't eat the chocolate, ate the raisins")
    }
    if (kept) flags.push(name); else if (seen) ruledOut.push(name);
  }
  return { flags, ruledOut };
}

export const findRedFlags = (text: string): string[] => checkRedFlags(text).flags;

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

/** What the app knows about the pet from its profile. A puppy, kitten or senior pet gets the same
 *  "very young or old" warning sign as when the owner writes it. */
export interface TriageContext { lifeStage?: 'young' | 'growing' | 'adult' | 'senior' }

export function triage(model: SymptomModel, text: string, ctx: TriageContext = {}): { result: AnalysisResult; predictions: Prediction[] } {
  const predictions = classify(model, text);
  const top = predictions[0];
  const confident = top.prob >= UNSURE_BELOW;
  const { flags: red, ruledOut } = checkRedFlags(text);
  const yellow = findYellowFlags(text);
  if ((ctx.lifeStage === 'young' || ctx.lifeStage === 'senior') && !yellow.includes(YOUNG_OR_OLD_TEXT)) yellow.push(`${YOUNG_OR_OLD_TEXT} (from the profile)`);

  let urgency: UrgencyLevel = confident ? CARE[top.label].base : UrgencyLevel.VetVisitSoon;
  if (yellow.length) urgency = max(urgency, UrgencyLevel.VetVisitSoon);
  if (red.length) urgency = UrgencyLevel.Emergency;

  // 2-3 items, like the original schema: red flags first, then the top conditions (3rd only if >= 15%)
  const conditions = predictions.slice(0, 3).filter((p, i) => i < 2 || p.prob >= 0.15).map(p => `${p.label} (${pct(p.prob)} match)`);
  if (!confident) conditions[0] = `Unclear - closest: ${conditions[0]}`;
  const possibleIssues = [...red.map(r => `Red flag: ${r}`), ...conditions].slice(0, 3);

  const recs: string[] = [];
  // The model and the warning-sign list are English only: say so when a description has (almost) no English in it,
  // e.g. Hindi or Telugu, rather than let "unclear" read as reassurance.
  if (!red.length && (text.match(/[a-z]/gi) ?? []).length < 3) recs.push('PetGuide can only read descriptions written in English, so it could not check this one for emergency signs. Please describe it in English, or contact a vet.');
  if (red.length) recs.push(`EMERGENCY: ${red.join(', ')}. Contact a vet or emergency animal hospital now. If a toxin is involved, bring the packaging and call a pet poison helpline on the way.`);
  // With a red flag, skip home-care tips (e.g. a food break) that could delay getting to a vet.
  if (red.length) recs.push('- Don\'t give food, medicines or home remedies and don\'t induce vomiting unless a vet tells you to.\n- Keep your pet calm and still while you travel (for heatstroke, cool with tepid water on the way).');
  else if (confident) recs.push(CARE[top.label].recs);
  else recs.push('- The description doesn\'t clearly match the five problem areas PetGuide knows about, so err on the side of caution and ask a vet.\n- Note when it started, what changed, and whether it is getting worse.');
  if (!red.length && ruledOut.length) recs.push(`You said there's no sign of: ${ruledOut.join(', ').toLowerCase()}. So this wasn't treated as an emergency. If that changes, or you're not sure, contact a vet or emergency clinic now.`);

  // The warning signs are a word list, so some emergencies are worded in ways it misses: always say when not to wait.
  if (!red.length) recs.push('PetGuide can miss an emergency. Whatever this result says, go to a vet now if your pet struggles to breathe, collapses or won\'t wake, has a seizure, bleeds a lot, can\'t pee, may have swallowed something harmful, or is getting worse fast.');

  // When a warning sign raised the urgency, leave out the reassuring "most cases settle" background so nothing
  // reads as a reason to wait.
  const explanation = [
    confident && urgency === CARE[top.label].base ? CARE[top.label].why : '',
    `How PetGuide decided: it compared your description, on this device, with example descriptions of ${model.classes.length} common problem areas (${model.classes.join(', ').toLowerCase()}). Closest: ${top.label} (${pct(top.prob)} match).`,
    yellow.length ? `Warning signs noticed: ${yellow.join(', ')}.` : '',
    red.length ? `Emergency warning signs: ${red.join(', ')}.` : '',
    !red.length && ruledOut.length ? `Ruled out by you: ${ruledOut.join(', ')}.` : '',
  ].filter(Boolean).join('\n\n');

  return {
    result: { possibleIssues, urgencyLevel: urgency, recommendations: recs.join('\n\n'), detailedExplanation: explanation, disclaimer: DISCLAIMER },
    predictions,
  };
}
