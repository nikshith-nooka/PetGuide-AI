// Lost-pet poster: only the contact details the owner picks go on it, and a pet named like a script tag is shown as
// plain text on the page and in the saved image, never run.
import { test, expect, guestWithPet } from './fixtures';

const NAME = '<script>alert(1)</script>';

test('poster with chosen contact details; a script-tag name stays text', async ({ page }) => {
  page.on('dialog', d => { throw new Error(`a dialog opened: ${d.message()}`); });
  await guestWithPet(page, { name: NAME, breed: 'Beagle' });
  await page.goto('lost-and-found');

  await page.getByLabel('Last seen (place, date and time)').fill('Elm Park, Tue around 6pm');
  await page.getByLabel('Markings and distinguishing features (optional)').fill('Tan with a white chest');
  // Nothing to reach the owner by: refused.
  await page.getByRole('button', { name: 'Create poster' }).click();
  await expect(page.getByText('Choose at least one way for people to reach you, and fill it in.')).toBeVisible();

  // Email only: the phone is unticked, so it stays off the poster even though one was typed.
  await page.getByLabel('Phone number for the poster').fill('555 0100');
  await page.getByRole('checkbox', { name: 'Phone number' }).uncheck();
  await page.getByRole('checkbox', { name: 'Email address' }).check();
  await page.getByLabel('Email address for the poster').fill('finder@example.com');
  await page.getByRole('button', { name: 'Create poster' }).click();

  const poster = page.locator('#printable-poster');
  await expect(poster).toContainText('LOST DOG');
  await expect(poster).toContainText(`Have you seen ${NAME.toUpperCase()}?`);
  await expect(poster).toContainText(`${NAME} is a Beagle dog.`);
  await expect(poster).toContainText('Last seen: Elm Park, Tue around 6pm');
  await expect(poster).toContainText('PLEASE email finder@example.com');
  await expect(poster).not.toContainText('555 0100');
  await expect(poster.locator('script')).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelectorAll('body script').length)).toBe(0);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as image' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('lost-script-alert-1-script.png');
  const png = await (await file.createReadStream()).toArray();
  expect(Buffer.concat(png).subarray(1, 4).toString()).toBe('PNG');
});
