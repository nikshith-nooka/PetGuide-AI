// Unknown addresses show "not found" instead of the intro (the live worker also answers them with a 404 status;
// vite preview can't, so the status is checked on the live site).
import { test, expect } from './fixtures';

for (const path of ['admin', 'login', 'signup', 'no-such-page']) {
  test(`/${path} shows not found`, async ({ page }) => {
    await page.goto(`./${path}`);
    await expect(page.getByRole('heading', { name: "There's nothing on this page" })).toBeVisible();
    await expect(page).toHaveTitle('Page not found · PetGuide');
    await page.getByRole('link', { name: 'Go to PetGuide' }).click();
    await expect(page.getByRole('heading', { name: "There's nothing on this page" })).toHaveCount(0);
  });
}
