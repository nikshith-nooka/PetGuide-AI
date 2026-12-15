// Onboarding: a new pet with breed, age and weight; the dashboard and profile show what was entered.
import { test, expect, startAsGuest } from './fixtures';

test('create a pet profile, then the dashboard shows it', async ({ page }) => {
  await startAsGuest(page);
  await expect(page).toHaveURL(/\/add-pet$/);
  // Only the name is required.
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByText(/Add a name so we know who/)).toBeVisible();

  await page.locator('input[name=pet-name]').fill('Mochi');
  await page.getByText('Cat', { exact: true }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'What breed is Mochi?' })).toBeVisible();
  await page.getByLabel('Breed', { exact: true }).fill('Persian');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('radio', { name: 'Roughly' }).click();
  await page.getByLabel('Years', { exact: true }).fill('3');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByLabel('Weight', { exact: true }).fill('4.2');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('radio', { name: 'Very active' }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Ready to meet Mochi' })).toBeVisible();
  await expect(page.getByText('Persian', { exact: true })).toBeVisible();
  await expect(page.getByText('About 3 y 0 m')).toBeVisible();
  await expect(page.getByText('4.2 kg')).toBeVisible();
  await expect(page.getByText('About the Persian')).toBeVisible();
  await page.getByRole('button', { name: 'Save Mochi' }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Mochi is all set')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Mochi/ }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/Persian/).filter({ visible: true }).first()).toBeVisible();

  // Saved for real: a reload (and the profile) still has it.
  await page.reload();
  await page.goto('pet-profile');
  await expect(page.getByText(/Persian/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('4.2 kg').filter({ visible: true }).first()).toBeVisible();
});
