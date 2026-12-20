// One URL per screen, with the plain History API (the app is a flat view switch, no router needed).
// Pure, so `npm run check` can test the route guard under plain node.
import type { FeatureView } from '../types.ts';

// The intro and sign-in screens sit in front of these (see App.tsx); '/' resolves to the dashboard or onboarding.
export type View = 'onboarding' | 'dashboard' | FeatureView;

export const PATHS: Record<View, string> = {
  onboarding: '/add-pet',
  dashboard: '/dashboard',
  checker: '/symptom-checker',
  wound_scanner: '/skin-scanner',
  chatbot: '/vet-assistant',
  nutrition: '/nutrition-planner',
  vet_finder: '/vet-finder',
  grooming: '/grooming-guides',
  lost_found: '/lost-and-found',
  library: '/pet-library',
  data: '/data-and-model',
  pet_profile: '/pet-profile',
  health_log: '/health-log',
  reminders: '/reminders',
  settings: '/settings',
  notifications: '/notifications',
  care_plan: '/care-plan',
  breeds: '/breeds',
  guides: '/care-guides',
  your_data: '/your-data',
};

// Old addresses from before onboarding replaced the photo-first profile builder.
const ALIASES: Record<string, View> = { '/create-profile': 'onboarding', '/profile-result': 'onboarding' };

// pet_profile works without a pet: it's where you load the sample pet or restore a backup (as does settings).
const NO_PET_NEEDED: View[] = ['onboarding', 'library', 'data', 'pet_profile', 'settings', 'notifications', 'breeds', 'guides', 'your_data'];

/** The phone tab bar: the screens that light up each tab. Every other screen lights up "More". */
export const TABS: { label: 'Home' | 'Records' | 'Health' | 'Care'; view: View; covers: View[] }[] = [
  { label: 'Home', view: 'dashboard', covers: ['dashboard'] },
  { label: 'Records', view: 'health_log', covers: ['pet_profile', 'health_log', 'reminders', 'vet_finder', 'care_plan'] },
  { label: 'Health', view: 'checker', covers: ['checker', 'wound_scanner', 'chatbot'] },
  { label: 'Care', view: 'nutrition', covers: ['nutrition', 'grooming', 'guides', 'breeds', 'library', 'lost_found'] },
];
/** sessionStorage key: a question another screen hands to the vet assistant to ask when it opens. */
export const ASK_KEY = 'petguide.ask';

export const tabOf = (v: View) => TABS.find(t => t.covers.includes(v))?.label ?? 'More';

/** The site's base path without the trailing slash: '' at the root, '/PetGuide-AI' on GitHub Pages (BASE_PATH at build
 *  time, see vite.config.ts). Plain node (the tests) has no Vite env, so it is ''. */
const BASE = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '');

/** The address of a screen, under the base path. */
export const urlOf = (v: View, base = BASE) => base + PATHS[v];

export const viewFromPath = (path: string, base = BASE): View | null => {
  if (base && (path === base || path.startsWith(`${base}/`))) path = path.slice(base.length);
  const p = path.replace(/\/+$/, '') || '/';
  return ALIASES[p] ?? (Object.keys(PATHS) as View[]).find(v => PATHS[v] === p) ?? null;
};

/** Every address the app answers: '/', each screen and the old aliases. Anything else is a 404 (cloudflare/worker.js). */
export const APP_PATHS = ['/', ...Object.values(PATHS), ...Object.keys(ALIASES)];
export const isAppPath = (path: string, base = BASE) => {
  if (base && (path === base || path.startsWith(`${base}/`))) path = path.slice(base.length);
  return APP_PATHS.includes(path.replace(/\/+$/, '') || '/');
};

/** Where a requested view actually lands, given whether a pet exists. */
export const resolveView = (v: View | null, hasPet: boolean): View => {
  if (!v) return hasPet ? 'dashboard' : 'onboarding';
  if (!hasPet && !NO_PET_NEEDED.includes(v)) return 'onboarding';
  return v;
};
