// Symptom checker: an emergency description is escalated, a sign the owner rules out ("didn't eat the chocolate") is
// not, and a mild description gets home care. Each check is saved to the pet's past checks.
import type { Page } from '@playwright/test';
import { test, expect, guestWithPet } from './fixtures';

async function check(page: Page, text: string) {
  const n = await page.locator('h3').count();
  await page.getByLabel('Describe the symptoms').fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('h3')).toHaveCount(n + 1);
  return page.locator('div.rounded-2xl', { has: page.locator('h3') }).last();
}

test('emergency, ruled-out and mild descriptions', async ({ page }) => {
  await guestWithPet(page, { name: 'Bruno', breed: 'Boxer', years: 5 });
  await page.goto('symptom-checker');
  await expect(page.getByText(/sort it into one of five areas/)).toBeVisible();

  const urgent = await check(page, 'He ate a whole bar of dark chocolate an hour ago and is shaking');
  await expect(urgent.locator('h3')).toHaveText('Go to a vet now');
  await expect(urgent).toContainText('Red flag: Possible toxin ingestion');
  await expect(urgent).toContainText('Contact a vet or emergency animal hospital now');
  await expect(urgent).toContainText('not a substitute for professional veterinary advice');

  const negated = await check(page, "he didn't eat the chocolate, I caught him sniffing the wrapper and took it away");
  await expect(negated.locator('h3')).not.toHaveText('Go to a vet now');
  await expect(negated).not.toContainText('Red flag');
  await expect(negated).toContainText(/Ruled out by you: .*toxin/i);
  await expect(negated).toContainText("You said there's no sign of");

  const mild = await check(page, 'A bit of dandruff on his back, otherwise happy and eating well');
  await expect(mild.locator('h3')).toHaveText('Home care should be enough for now');
  await expect(mild).toContainText('Skin Irritations');

  await page.getByRole('button', { name: 'Past checks (3)' }).click();
  const past = page.getByRole('dialog', { name: "Bruno's past symptom checks" });
  await expect(past.getByRole('listitem')).toHaveCount(3);
  await expect(past).toContainText('Emergency');
});
