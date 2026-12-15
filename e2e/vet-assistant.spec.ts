// Vet assistant: an everyday question is answered with a passage from a named built-in care note, never made up.
import { test, expect, guestWithPet } from './fixtures';

test('answers a care question with its source', async ({ page }) => {
  await guestWithPet(page, { name: 'Olive', breed: 'Border Collie' });
  await page.goto('vet-assistant');
  await expect(page.getByText('General information only, not a substitute for a vet.')).toBeVisible();

  await page.getByLabel('Your question').fill('how often do I need to cut her claws?');
  await page.getByRole('button', { name: 'Send' }).click();
  const answer = page.locator('article').first();
  await expect(answer.locator('p').first()).toHaveText('From the notes: Nail trimming');
  await expect(answer).toContainText('every 3-6 weeks');

  // Something the notes don't cover gets an honest "no close match", not an invented answer.
  await page.getByLabel('Your question').fill('what is the capital of australia');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText("I couldn't find a close match in the offline notes.")).toBeVisible();
});
