// Backup and restore: download a backup, delete everything, restore it and the pet is back with its records. A
// malicious backup (a correct checksum, but a script URL as a photo and an unknown field) is refused and changes nothing.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { test, expect, guestWithPet } from './fixtures';

/** The app's checksum: SHA-256 over JSON with sorted keys (lib/db.ts, canonical). */
const canonical = (v: unknown): string => Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter(k => (v as Record<string, unknown>)[k] !== undefined).map(k => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`
  : JSON.stringify(v);

test('download, delete all, restore; a malicious backup is refused', async ({ page }, info) => {
  await guestWithPet(page, { name: 'Hazel', breed: 'Beagle', weight: '11.5' });

  await page.goto('your-data');
  await expect(page.getByRole('heading', { name: 'Your data' })).toBeVisible();
  await expect(page.locator('dt', { hasText: /^Pets$/ }).locator('+ dd')).toHaveText('1');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const file = info.outputPath('backup.json');
  await (await download).saveAs(file);
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  expect(backup.app).toBe('petguide');
  expect(backup.data.pets.map((p: { name: string }) => p.name)).toEqual(['Hazel']);

  await page.getByRole('button', { name: 'Delete all my data' }).click();
  await page.getByRole('dialog', { name: 'Delete all your data?' }).getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByText('All data deleted')).toBeVisible();
  await page.goto('dashboard');
  await expect(page).toHaveURL(/\/add-pet$/); // no pets left

  await page.goto('your-data');
  await page.locator('input[name=backup]').setInputFiles(file);
  const preview = page.getByRole('dialog', { name: 'Restore this backup?' });
  await expect(preview).toContainText('the checksum matches and every record is valid. Nothing has been changed yet.');
  await preview.getByRole('button', { name: /^Restore \d+ records$/ }).click();
  await expect(page.getByText('Backup restored')).toBeVisible();
  await page.goto('pet-profile');
  await expect(page.getByRole('heading', { name: /Hazel/ }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('#weight')).toContainText('11.5 kg');

  // A backup re-signed with a valid checksum, carrying a second pet with a script URL photo and an unknown field.
  const evil = structuredClone(backup);
  evil.data.pets.push({ ...backup.data.pets[0], id: 'intruder', name: 'Intruder', photo: 'javascript:alert(1)', isAdmin: true });
  evil.checksum = createHash('sha256').update(canonical(evil.data)).digest('hex');
  const evilFile = info.outputPath('evil.json');
  writeFileSync(evilFile, JSON.stringify(evil));
  await page.goto('your-data');
  await page.locator('input[name=backup]').setInputFiles(evilFile);
  await expect(preview).toContainText("This backup can't be restored.");
  await expect(preview.getByRole('listitem').first()).toHaveText(/photo|isAdmin/);
  await expect(preview.getByRole('button', { name: /^Restore/ })).toHaveCount(0);
  await preview.getByRole('button', { name: 'Cancel' }).click();

  // Nothing changed: still only Hazel.
  const after = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const check = info.outputPath('after.json');
  await (await after).saveAs(check);
  expect(JSON.parse(readFileSync(check, 'utf8')).data.pets.map((p: { name: string }) => p.name)).toEqual(['Hazel']);
});
