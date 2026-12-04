// Static grooming guides keyed by coat type (breeds map to a coat in data/breeds.ts).
import type { GroomingGuide } from '../types';
import type { CoatType } from './breeds';

export type GroomingKey = CoatType | 'small_mammal' | 'bird' | 'reptile';

export const COAT_LABELS: Record<GroomingKey, string> = {
  short: 'Short, smooth coat',
  double: 'Double coat (thick undercoat)',
  long: 'Long coat',
  silky: 'Silky / drop coat (low shedding)',
  wire: 'Wire coat (terriers)',
  hairless: 'Hairless',
  small_mammal: 'Rabbit / small mammal',
  bird: 'Bird',
  reptile: 'Reptile',
};

const NAILS: GroomingGuide = {
  topic: 'Nail Trimming',
  guide: '1. Trim every 3-6 weeks, or when nails click on the floor.\n2. Hold the paw gently and press the pad to extend the nail.\n3. Clip small slivers at a 45° angle, stopping before the pink quick (on dark nails, stop when a dark dot appears in the centre of the cut).\n4. If you nick the quick, press styptic powder or cornflour on it for a minute.\n5. Reward after every paw - short, positive sessions beat one long struggle.',
  tools: ['Guillotine or scissor-style nail clippers (or a nail grinder)', 'Styptic powder', 'Treats'],
};

const EARS: GroomingGuide = {
  topic: 'Ear Cleaning',
  guide: '1. Look inside the ears weekly: they should be pale pink and not smelly.\n2. Clean only when dirty: fill the canal with a vet ear cleaner, massage the base for 20-30 seconds, then let your pet shake.\n3. Wipe the visible ear with cotton wool. Never push cotton buds into the canal.\n4. Redness, odour, discharge, head shaking or pain need a vet visit, not more cleaning.',
  tools: ['Veterinary ear-cleaning solution', 'Cotton wool pads'],
};

const TEETH: GroomingGuide = {
  topic: 'Teeth',
  guide: '1. Use pet toothpaste only (human toothpaste can contain xylitol or fluoride).\n2. Let your pet lick the paste off your finger for a few days.\n3. Lift the lip and brush the outer surfaces of the back teeth in small circles; 30 seconds per side is enough.\n4. Aim for daily brushing; dental chews with a VOHC seal help between brushes.',
  tools: ['Pet toothbrush or finger brush', 'Enzymatic pet toothpaste'],
};

const bath = (freq: string, extra = ''): GroomingGuide => ({
  topic: 'Bathing',
  guide: `1. ${freq}\n2. Brush out tangles first - water tightens mats.\n3. Use lukewarm water and a pet shampoo; keep it out of eyes and ears.\n4. Rinse thoroughly (left-over shampoo itches), then towel and dry fully, especially skin folds.${extra}`,
  tools: ['Pet shampoo (and conditioner for long coats)', 'Absorbent towels', 'Non-slip mat'],
});

export const GROOMING: Record<GroomingKey, GroomingGuide[]> = {
  short: [
    { topic: 'Brushing', guide: '1. Brush once a week (twice during shedding season).\n2. Use a rubber curry brush in circular motions to lift dead hair, then a bristle brush in the direction of growth.\n3. Finish with a soft cloth for shine. Use the session to check for lumps, ticks and skin changes.', tools: ['Rubber curry brush', 'Bristle brush', 'Grooming mitt'] },
    bath('Bathe every 1-3 months, or when dirty. Cats rarely need baths.'),
    NAILS, EARS, TEETH,
  ],
  double: [
    { topic: 'Brushing and De-shedding', guide: '1. Brush 2-3 times a week, daily during seasonal "coat blow".\n2. Line-brush: part the coat and brush from the skin outwards, section by section.\n3. Use an undercoat rake to remove loose undercoat, then a slicker on the top coat.\n4. Never shave a double coat - it insulates against heat as well as cold and may not grow back properly.', tools: ['Undercoat rake', 'Slicker brush', 'Wide-tooth comb', 'High-velocity dryer (optional)'] },
    bath('Bathe every 2-3 months; make sure the undercoat dries completely to avoid hot spots.'),
    NAILS, EARS, TEETH,
  ],
  long: [
    { topic: 'Daily Combing', guide: '1. Comb daily right down to the skin - mats start close to the skin behind ears, in armpits and on the belly.\n2. Work in small sections with a wide-tooth comb, then a fine comb.\n3. Tease small tangles apart with your fingers; never pull. Mats close to the skin are safest removed by a groomer or vet.\n4. Keep the area under the tail trimmed for hygiene.', tools: ['Wide- and fine-tooth metal comb', 'Slicker brush', 'Detangling spray', 'Blunt-tip scissors (for hygiene trims only)'] },
    bath('Bathe monthly for long-coated dogs; long-haired cats only when needed. Use conditioner and blow-dry on low heat while brushing.'),
    { topic: 'Face and Eyes', guide: '1. Wipe tear stains daily with a damp soft cloth.\n2. Keep hair around the eyes trimmed short by a groomer.\n3. Persistent tearing, squinting or redness needs a vet check.', tools: ['Soft cloths', 'Saline eye wipes'] },
    NAILS, EARS, TEETH,
  ],
  silky: [
    { topic: 'Brushing', guide: '1. Brush daily if the coat is kept long, 2-3 times a week in a short "puppy cut".\n2. Use a pin brush followed by a metal comb to find hidden tangles.\n3. These coats shed little, so loose hair stays in the coat and mats - don\'t skip sessions.\n4. Book a professional trim every 6-8 weeks.', tools: ['Pin brush', 'Metal comb', 'Detangling spray'] },
    bath('Bathe every 3-4 weeks with shampoo and conditioner.'),
    EARS, NAILS, TEETH,
  ],
  wire: [
    { topic: 'Coat Stripping', guide: '1. Brush weekly with a slicker and comb the furnishings (beard and leg hair).\n2. Every 3-4 months, hand-strip (pull out dead outer hair along the growth direction) to keep the harsh texture and colour - a groomer can do this.\n3. Clipping is fine for pets but softens the coat.\n4. Wipe the beard after meals to keep it clean.', tools: ['Slicker brush', 'Metal comb', 'Stripping knife or finger cots'] },
    bath('Bathe only every 2-3 months - frequent baths soften the wiry coat.'),
    NAILS, EARS, TEETH,
  ],
  hairless: [
    { topic: 'Skin Care', guide: '1. Bathe weekly with a gentle shampoo to remove the oily build-up that would otherwise be absorbed by fur.\n2. Dry thoroughly and keep warm afterwards.\n3. Use a pet-safe sunscreen on exposed skin if your pet sunbathes by a window, and limit direct sun.\n4. Clean ears and between the toes weekly - wax and oil collect there.', tools: ['Gentle pet shampoo', 'Soft towels', 'Pet-safe sunscreen', 'Warm sweater or blanket'] },
    NAILS, EARS, TEETH,
  ],
  small_mammal: [
    { topic: 'Brushing', guide: '1. Short-haired rabbits and guinea pigs: brush weekly, daily during moults.\n2. Long-haired breeds (Angora, Peruvian) need daily grooming to prevent mats and wool block.\n3. Never bathe rabbits - it is stressful and they chill easily. Spot-clean with a damp cloth.', tools: ['Soft brush', 'Fine-tooth comb', 'Rubber grooming glove'] },
    { topic: 'Teeth and Nails', guide: '1. Teeth grow continuously: unlimited hay and safe chew items keep them worn down.\n2. Check front teeth weekly; drooling, dropping food or weight loss needs a vet.\n3. Trim nails every 4-6 weeks, avoiding the quick.', tools: ['Small-animal nail clippers', 'Grass hay', 'Untreated wood chews'] },
    { topic: 'Bottom Check', guide: 'Check the rear end daily, especially in summer: soiled fur attracts flies (flystrike), which is an emergency.', tools: ['Damp cloth', 'Blunt-tip scissors'] },
  ],
  bird: [
    { topic: 'Bathing', guide: '1. Offer a shallow dish of lukewarm water or a gentle mist spray a few times a week.\n2. Let the bird dry in a warm, draught-free room. No soaps.', tools: ['Shallow bath dish', 'Clean spray bottle'] },
    { topic: 'Nails, Beak and Wings', guide: '1. Varied perches of different widths keep nails and feet healthy.\n2. Nail trims and any wing clipping are best done by an avian vet.\n3. Never trim a beak at home - overgrowth signals a health problem.', tools: ['Perches of varying widths and textures'] },
  ],
  reptile: [
    { topic: 'Shedding', guide: '1. Provide a humid hide during shedding.\n2. Stuck shed on toes or tail tips can be loosened with a lukewarm shallow soak.\n3. Repeated bad sheds usually mean humidity or diet is wrong - review husbandry with a reptile vet.', tools: ['Humid hide with damp moss', 'Shallow soaking tub', 'Hygrometer'] },
    { topic: 'Nails', guide: 'Nails are usually worn down by rough surfaces like rocks and branches. Overgrown nails should be trimmed by a reptile vet.', tools: ['Rough basking rocks or branches'] },
  ],
};

export function groomingKeyFor(category: string): GroomingKey | undefined {
  if (/bird/i.test(category)) return 'bird';
  if (/reptile/i.test(category)) return 'reptile';
  if (/small|mammal/i.test(category)) return 'small_mammal';
  return undefined;
}
