# Symptom checker: triage evaluation

Set: `ml/eval/triage_cases.json`, 159 owner descriptions written by hand for this evaluation (dogs 111, cats 48;
11 young, 127 adult and 21 senior pets; paraphrases and look-alikes). Each has an urgency label: 92 Emergency (a red flag),
44 Vet Visit Soon, 23 Home Care. Scored with `node scripts/eval_triage.ts`, the way the app runs triage
(`symptoms_v2.json`, the red-flag rules, the pet's life stage).

- **Red-flag recall**: share of Emergency descriptions that the app escalates to Emergency. Must be 100%.
- **Urgency accuracy**: predicted level equals the label.
- **Over-triage**: predicted level higher than the label (the safe direction). **Under-triage**: lower.

## Before and after

| split | n | red-flag recall | urgency accuracy | over-triage | under-triage |
|---|---|---|---|---|---|
| all, before (61c6529) | 159 | 47.8% | 59.1% | 6.3% | 34.6% |
| all, after | 159 | **100%** | **89.3%** | 6.3% | 4.4% |
| dev, before / after | 88 | 52.1% / 100% | 64.8% / 90.9% | 5.7% / 5.7% | 29.5% / 3.4% |
| test, before / after | 41 | 41.7% / 100% | 56.1% / 90.2% | 4.9% / 4.9% | 39.0% / 4.9% |
| holdout, before | 30 | 45.0% | 46.7% | 10.0% | 43.3% |
| holdout, first score after the change | 30 | 75.0% | 66.7% | 10.0% | 23.3% |
| holdout, after fixing its misses | 30 | 100% | 83.3% | 10.0% | 6.7% |

## How to read this honestly

- The `dev` and `test` descriptions were both visible while the red-flag rules were widened, so their after-scores
  are optimistic.
- The `holdout` descriptions were written after that change and scored once: **75% red-flag recall**. That is the
  best estimate of how the widened rules do on phrasings they were not written for. The five misses were then
  fixed (nibbled lilies, pale gums, laboured breathing, "a car hit her", drain cleaner), because a missed red flag
  is never acceptable. After that, every Emergency description in the set escalates.
- `npm test` now fails if any Emergency description in the set stops escalating.
- All descriptions are hand-written, not from real owners. Real wording will differ; expect new misses and add
  them to the set when found.

## What changed (`lib/symptomModel.ts`)

Escalation was only strengthened. Every earlier pattern is kept; the rules were widened and five red flags added:

- Wider phrasing for breathing trouble (open-mouth breathing in cats, heaving sides, "can barely breathe", noisy or
  laboured breathing, pale/grey/purple gums, throat swelling with gasping), seizures ("had a fit", jerking, foaming),
  toxins (more verbs such as chewed, licked, nibbled; more substances such as sugar-free gum, rat bait, slug pellets,
  drain cleaner, pills and tablets; dog flea products on a cat), bloat, heavy bleeding ("pouring", "spurting",
  bleeding through pressure), collapse ("won't respond", "went limp"), urinary blockage (straining in the litter
  tray with nothing or a few drops), trauma (falls from a height, vans and buses, puncture wounds), heatstroke
  (left in a hot car) and vomiting blood ("coffee grounds").
- New flags: sudden hind-leg paralysis, difficult birth, eye out of its socket, possible blockage (swallowed a sock,
  string, corn cob; can't keep water down), snake bite by species name.

## What did not change

- Over-triage stayed at 6.3%. All over-triaged cases are Home Care descriptions that the text model is unsure
  about, which the app sends to "see a vet soon" on purpose. None came from a red-flag rule.

## Negation

Set: `ml/eval/triage_negation.json`, 41 descriptions where a warning sign is denied ("he's not bleeding heavily",
"she hasn't collapsed") mixed with real emergencies phrased with a negative ("he isn't breathing", "she doesn't
respond"). 21 are Emergency.

| | n | red-flag recall | urgency accuracy | over-triage | under-triage |
|---|---|---|---|---|---|
| before (ec08f56) | 41 | 85.7% | 46.3% | 46.3% | 7.3% |
| after | 41 | **100%** | **75.6%** | 22.0% | 2.4% |

- The three misses before were real emergencies the rules didn't catch at all: "isn't breathing" (twice) and
  "doesn't respond". The breathing and collapse rules now include those phrasings.
- A warning sign counts as ruled out only when a negative word ("no", "not", "never", "without", "isn't",
  "hasn't"...) comes up to three words before it. The result says which signs you ruled out. Every other
  match still escalates, and the four existing sets scored exactly the same as before.
- Remaining over-triage is on purpose: the negative sits inside the matched phrase ("gums are not pale", "isn't
  panting"), or the word is an emergency anyway ("rat poison"). When unsure, PetGuide escalates.
- One case was under-triaged by the text model (a torn nail labelled "see a vet soon", predicted home care). Fixed
  below.

## Torn or broken nail

A torn or broken nail usually needs a vet to trim or treat it even after the bleeding stops, but the text model read
"he's not bleeding heavily, the torn nail stopped after I held pressure" as home care. A new warning sign,
*Torn or broken nail* ("torn nail", "broken claw", "nail is split", "ripped dewclaw"...), raises the result to
"see a vet soon". It never lowers anything, and it doesn't match nails that are only long ("her nails are long and
click on the floor" stays home care).

| set | n | red-flag recall | urgency accuracy | over-triage | under-triage |
|---|---|---|---|---|---|
| negation, before (0f51a7f) | 41 | 100% | 75.6% | 22.0% | 2.4% |
| negation, after | 41 | 100% | **78.0%** | 22.0% | **0%** |
| all 159, before / after | 159 | 100% / 100% | 89.3% / 89.3% | 6.3% / 6.3% | 4.4% / 4.4% |

- No description in any set became over-triaged; dev, test and holdout scored exactly as before.
- This was written after seeing the case it fixes, so the negation "after" number is optimistic: one case moved.
- The seven under-triaged descriptions left in the main set (skin, eye, urinary and appetite cases the text model
  reads as home care) are not nail cases and are unchanged. A keyword rule for each would be fitted to the set.

Full per-case output, including every remaining over-triaged description: `ml/reports/triage_eval.json`.
