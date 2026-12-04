import type { ReactElement } from 'react';

export type Species = 'dog' | 'cat' | 'other';

export interface Pet {
  name: string;
  age: string; // typical lifespan of the breed/species, as shown on the dashboard
  breed: string;
  species: Species;
}

// A const object instead of an enum so lib/*.ts also runs under plain `node` (type stripping) for `npm run check`.
export const UrgencyLevel = {
  HomeCare: 'Home Care',
  VetVisitSoon: 'Vet Visit Soon',
  Emergency: 'Emergency',
} as const;
export type UrgencyLevel = (typeof UrgencyLevel)[keyof typeof UrgencyLevel];

export interface AnalysisResult {
  possibleIssues: string[];
  urgencyLevel: UrgencyLevel;
  recommendations: string;
  detailedExplanation: string;
  disclaimer: string;
}

export interface Prediction {
  label: string;
  prob: number;
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  analysis?: AnalysisResult;
  // symptom checker: what the model predicted, so the user can confirm/correct it
  predictions?: Prediction[];
  input?: string;
}

export interface PetAnalysisDetails {
  breed: string;
  species?: Species; // extra, optional: not part of the original Gemini schema
  estimatedAgeSpan: string;
  commonEatingHabits: string;
  idealLivingConditions: string;
  possibleDiseases: string[];
  suggestedFoodItems: string[];
  notes?: string;
}

export type FeatureView =
  | 'checker' | 'chatbot' | 'nutrition' | 'vet_finder' | 'grooming' | 'lost_found' | 'wound_scanner' | 'library' | 'data';

export interface Feature {
  title: string;
  description: string;
  icon: ReactElement<{ className?: string }>;
  view: FeatureView;
  enabled: boolean;
}

export interface NutritionPlan {
  dailyCalories: string;
  feedingSchedule: string;
  mealSuggestions: {
    meal: string;
    food: string;
    portion: string;
  }[];
  healthySnacks: string[];
  foodsToAvoid: string[];
  generalTips: string;
  disclaimer: string;
}

export interface Vet {
  name: string;
  address?: string;
  phone?: string;
}

export interface GroomingGuide {
  topic: string;
  guide: string;
  tools: string[];
}

export interface WoundAnalysisResult {
  issueType: string;
  urgencyLevel: UrgencyLevel;
  careRecommendations: string;
  thingsToWatchFor: string[];
  disclaimer: string;
}

export interface PetLibraryDetails {
  history: string;
  temperament: string;
  physicalCharacteristics: string;
  careRequirements: string;
}

export interface PetLibraryEntry {
  name: string;
  category: string;
  details: PetLibraryDetails;
}
