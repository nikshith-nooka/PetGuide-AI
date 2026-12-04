// Guidance shown for each class of the skin model (ml/train_image.py --task skin).
import { UrgencyLevel } from '../types.ts';

export interface SkinCare {
  name: string;
  urgency: UrgencyLevel;
  care: string;
  watch: string[];
}

export const SKIN_CARE: Record<string, SkinCare> = {
  Bacterial_dermatosis: {
    name: 'Possible bacterial skin infection (pyoderma)',
    urgency: UrgencyLevel.VetVisitSoon,
    care: 'Bacterial skin infections usually need prescription treatment (medicated shampoo, topical or oral antibiotics) and the underlying cause - often allergies or parasites - addressed.\n\n- Book a vet appointment in the next few days.\n- Keep the area clean and dry; gently clip surrounding hair only if your pet tolerates it.\n- Prevent licking and scratching (cone or soft T-shirt).\n- Don\'t use human antibiotic creams, alcohol or essential oils.',
    watch: ['Spreading redness, pustules or crusts', 'Bad smell or discharge', 'Fever, lethargy or loss of appetite', 'Pain when touched'],
  },
  Fungal_infections: {
    name: 'Possible fungal infection (e.g. ringworm or yeast)',
    urgency: UrgencyLevel.VetVisitSoon,
    care: 'Fungal infections such as ringworm and Malassezia yeast need a vet to confirm (skin scrape, culture or Wood\'s lamp) and prescribe antifungals.\n\n- Book a vet appointment.\n- Ringworm can spread to people and other pets: wash hands after handling, wash bedding hot, and vacuum.\n- Keep the area dry; prevent licking.',
    watch: ['Circular patches of hair loss that grow', 'Greasy, smelly or darkened skin', 'Lesions on people or other pets in the house', 'Spreading to the face or paws'],
  },
  Healthy: {
    name: 'No obvious skin problem detected',
    urgency: UrgencyLevel.HomeCare,
    care: 'The photo looks most like healthy skin and coat to the model.\n\n- Keep up regular brushing and parasite prevention.\n- If your pet is still scratching, licking or uncomfortable, trust that over the photo - see a vet.',
    watch: ['New redness, hair loss, scabs or lumps', 'Persistent scratching or licking', 'Changes in an existing lump'],
  },
  Hypersensitivity_allergic_dermatosis: {
    name: 'Possible allergic skin disease',
    urgency: UrgencyLevel.VetVisitSoon,
    care: 'Allergic skin disease (flea allergy, environmental or food allergy) is very common and causes itching, redness and secondary infections.\n\n- Check for fleas and use a vet-recommended flea preventive for every pet in the home.\n- Book a vet visit to discuss anti-itch treatment and whether a food trial is needed.\n- Rinse paws after walks; prevent self-trauma with a cone if needed.',
    watch: ['Open sores or hot spots', 'Ear infections alongside the itching', 'Facial swelling or hives (go to a vet immediately)', 'Itching that stops your pet sleeping'],
  },
};

// Shown before any scan: the model only knows 4 skin categories, so wounds are triaged by these rules instead.
export const WOUND_EMERGENCY_SIGNS = [
  'Bleeding that does not stop after 5 minutes of firm pressure',
  'Deep, gaping or puncture wounds (including bite wounds)',
  'Wounds on the eye, chest or abdomen',
  'Sudden facial swelling, hives or breathing difficulty',
  'Burns, or a wound from being hit by a car',
];
