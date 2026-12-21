// Breed photo check with the real on-device model (onnxruntime-web, WebAssembly under the CSP). Offline and not yet
// saved, it says plainly that it needs a one-time download; back online it downloads, recognises the dog and fills in
// the breed.
import { fileURLToPath } from 'node:url';
import { test, expect, startAsGuest } from './fixtures';

const photo = fileURLToPath(new URL('../public/media/collage-dog.jpg', import.meta.url)); // 115 kB, a bundled photo

test('breed from a photo, or the honest download-needed state', async ({ page, context, allowErrors }) => {
  test.setTimeout(180_000);
  await startAsGuest(page);
  await page.locator('input[name=pet-name]').fill('Scout');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: /Find it from a photo/ }).click();

  // Offline before the model was ever saved.
  // Firefox logs the same error object as "JSHandle@object".
  allowErrors(/^Failed to load resource: net::ERR_(FAILED|INTERNET_DISCONNECTED)$|^Breed model failed: (TypeError: Failed to fetch|JSHandle@object)/);
  await context.setOffline(true);
  await page.locator('#pet-analyzer-upload').setInputFiles(photo);
  await page.getByRole('button', { name: 'Find the breed' }).click();
  await expect(page.getByRole('alert')).toHaveText(/needs a one-time download, and PetGuide couldn't reach the internet/);

  // Online: the model downloads (with progress) and runs on this device.
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Find the breed' }).click();
  const top = page.getByRole('button', { name: /^(?!Downloading).*\d+%$/ }).first();
  await expect(top).toBeVisible({ timeout: 150_000 });
  await expect(page.getByText(/Worked out on this device in \d+ ms\./)).toBeVisible();
  const label = (await top.locator('span span').first().textContent())!.trim();
  expect(label.length).toBeGreaterThan(2);
  await top.click();
  await expect(page.getByRole('combobox', { name: 'Breed' })).toHaveValue(label);
  await expect(page.getByText("Photo added. It will be Scout's profile picture.")).toBeVisible();
});
