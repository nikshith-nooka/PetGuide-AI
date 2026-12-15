// Health records and weight: a vaccination and a vet visit are saved and listed; two weigh-ins 20 days apart with a
// 20% gain raise the gentle fast-change flag, quoting the care note it comes from.
import { test, expect, guestWithPet } from './fixtures';

const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10); // the browser runs in UTC

test('add health records and weights, with the fast-change flag', async ({ page }) => {
  await guestWithPet(page, { name: 'Rex', breed: 'Labrador Retriever' });
  await page.goto('health-log');
  await expect(page.getByRole('heading', { name: 'Health records', level: 1 })).toBeVisible();

  await page.getByRole('tab', { name: 'Vaccinations' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add vaccination' });
  await dialog.getByLabel('Vaccine').fill('Rabies');
  await dialog.getByLabel('Date given').fill(day(30));
  await dialog.getByLabel('Next due (optional)').fill(day(-335));
  await dialog.getByRole('button', { name: 'Add vaccination' }).click();
  await expect(page.getByText('Vaccination added')).toBeVisible();
  await expect(dialog).toBeHidden();
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByText('Rabies')).toBeVisible();
  await expect(page.getByRole('tab', { name: /Vaccinations\s*1/ })).toBeVisible();

  await page.getByRole('tab', { name: 'Vet visits' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const visit = page.getByRole('dialog', { name: 'Add vet visit' });
  await visit.getByLabel('Date').fill(day(30));
  await visit.getByLabel('Clinic').fill('Elm Park Vets');
  await visit.getByLabel('Reason').fill('Annual check-up');
  await visit.getByRole('button', { name: 'Add vet visit' }).click();
  await expect(panel.getByText('Annual check-up')).toBeVisible();

  // A required field left empty is refused inline, and nothing is added.
  await page.getByRole('tab', { name: 'Medications' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const med = page.getByRole('dialog', { name: 'Add medication' });
  await med.getByRole('button', { name: 'Add medication' }).click();
  await expect(med.getByText('Medication name is required')).toBeVisible();
  await med.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('tab', { name: 'Medications', exact: true })).toBeVisible();

  // Weights: 30 kg twenty days ago, 36 kg today.
  await page.goto('pet-profile');
  const weight = page.locator('#weight');
  await weight.getByRole('spinbutton', { name: 'Weight' }).fill('30');
  await weight.getByLabel('Date').fill(day(20));
  await weight.getByRole('button', { name: 'Log' }).click();
  await expect(weight.getByText('One weigh-in so far.')).toBeVisible();
  await expect(weight.getByRole('status')).toHaveCount(0);
  await weight.getByRole('spinbutton', { name: 'Weight' }).fill('36');
  await weight.getByLabel('Date').fill(day(0));
  await weight.getByRole('button', { name: 'Log' }).click();
  await expect(weight.getByRole('img', { name: /Weight from 30.0 kg on .* to 36.0 kg/ })).toBeVisible();
  const flag = weight.getByRole('status');
  await expect(flag).toContainText("Rex's weight went up 20% in 20 days");
  await expect(flag).toContainText('aim for a slow loss of about 1-2% of body weight per week');
  await expect(weight.getByText(/^\+6(\.0)? kg since/)).toBeVisible();

  // An impossible weight is refused with the schema's message.
  await weight.getByRole('spinbutton', { name: 'Weight' }).fill('500');
  await weight.getByRole('button', { name: 'Log' }).click();
  await expect(weight.getByText(/under 200 kg/)).toBeVisible();
});
