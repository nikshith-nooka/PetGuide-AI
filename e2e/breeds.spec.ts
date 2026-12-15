// Breed explorer: filters narrow the list, two breeds compare side by side, and "find breeds like mine" lists breeds
// with what they have in common with the pet's breed.
import { test, expect, guestWithPet } from './fixtures';

test('filter, compare two, then find breeds like mine', async ({ page }) => {
  await guestWithPet(page, { name: 'Daisy', breed: 'Beagle' });
  await page.goto('breeds');
  const status = page.getByRole('status').filter({ hasText: /breeds?\./ });
  await expect(status).toHaveText(/^58 breeds\./);

  await page.getByLabel('Species').selectOption('cat');
  const cats = Number((await status.textContent())!.match(/^(\d+)/)![1]);
  expect(cats).toBeGreaterThan(0);
  expect(cats).toBeLessThan(58);
  const cards = page.getByRole('main').getByRole('listitem').filter({ has: page.getByRole('button', { name: /details$/ }) });
  await expect(cards).toHaveCount(cats);
  for (const species of await cards.locator('h2 + span').allTextContents()) expect(species).toBe('Cat');

  await page.getByLabel('Search breeds').fill('persian');
  await expect(status).toHaveText(/^1 breed\./);
  await page.getByLabel('Search breeds').fill('');
  await page.getByLabel('Species').selectOption('dog');

  const card = (name: string) => cards.filter({ has: page.getByRole('heading', { name, exact: true }) });
  await card('Beagle').getByLabel('Compare').check();
  await card('Pug').getByLabel('Compare').check();
  await expect(page.getByText('2 of 3 picked to compare')).toBeVisible();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  const table = page.getByRole('dialog', { name: 'Compare breeds' }).getByRole('table');
  await expect(table.getByRole('columnheader')).toHaveText(['', 'Beagle', 'Pug']);
  await expect(table.getByRole('rowheader')).toContainText(['Species', 'Coat', 'Size', 'Energy', 'Lifespan']);
  await page.getByRole('dialog', { name: 'Compare breeds' }).getByRole('button', { name: 'Close' }).click();

  await expect(page.getByText('Daisy is a Beagle.')).toBeVisible();
  await page.getByRole('button', { name: 'Find breeds like mine' }).click();
  const like = page.getByRole('button', { name: /In common:/ });
  await expect(like.first()).toBeVisible();
  expect(await like.count()).toBeGreaterThan(0);
  await expect(like.filter({ hasText: /^Beagle/ })).toHaveCount(0);
  await like.first().click();
  await expect(page.getByRole('dialog').getByText(/Source:/).first()).toBeVisible();
});
