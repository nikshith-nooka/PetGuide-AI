// Shared test fixture: every test fails if the page logs a console error, throws, or the Content Security Policy
// blocks anything. A test that expects some errors (going offline) lists them with `allowErrors`.
import { test as base, expect, type Page } from '@playwright/test';

type Fixtures = { allowErrors: (re: RegExp) => void };

export const test = base.extend<Fixtures>({
  allowErrors: [async ({ page }, use, info) => {
    const allowed: RegExp[] = [];
    const problems: string[] = [];
    const watch = (p: Page) => {
      p.on('console', m => { if (m.type() === 'error' && !allowed.some(re => re.test(m.text()))) problems.push(`console.error: ${m.text()}`); });
      p.on('pageerror', e => problems.push(`page error: ${e.message}`));
    };
    // CSP violations are reported as events, not always as console errors: turn each into one with its directive.
    await page.context().addInitScript(() => {
      addEventListener('securitypolicyviolation', e => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`));
    });
    watch(page);
    page.context().on('page', watch);
    await use(re => { allowed.push(re); });
    expect(problems, `${info.title}: console errors, page errors or CSP violations`).toEqual([]);
  }, { auto: true }],
});

export { expect };

/** The intro, then "Continue without an account". */
export async function startAsGuest(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Get Started' }).click();
  await page.getByRole('button', { name: 'Continue without an account' }).click();
}

export type NewPet = { name: string; species?: 'Dog' | 'Cat'; breed?: string; years?: number; weight?: string };

/** Onboarding with the given answers; skips the rest. Ends on the dashboard. */
export async function addPet(page: Page, p: NewPet) {
  await page.locator('input[name=pet-name]').fill(p.name);
  if (p.species && p.species !== 'Dog') await page.getByText(p.species, { exact: true }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  if (p.breed) {
    await page.getByLabel('Breed', { exact: true }).fill(p.breed);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
  } else await page.getByRole('button', { name: 'Not sure', exact: true }).click();
  if (p.years !== undefined) {
    await page.getByRole('radio', { name: 'Roughly' }).click();
    await page.getByLabel('Years', { exact: true }).fill(String(p.years));
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
  } else await page.getByRole('button', { name: 'Skip for now' }).click();
  if (p.weight) {
    await page.getByLabel('Weight', { exact: true }).fill(p.weight);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
  } else await page.getByRole('button', { name: 'Skip for now' }).click();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await page.getByRole('button', { name: `Save ${p.name}` }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

/** A guest with one pet, on the dashboard. */
export async function guestWithPet(page: Page, p: NewPet) {
  await startAsGuest(page);
  await addPet(page, p);
}
