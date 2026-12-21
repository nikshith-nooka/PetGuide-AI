// Visual regression on five screens whose content doesn't depend on today's date. Baselines are Linux (CI); make them
// in the Playwright container: docker run --rm -v "$PWD:/w" -w /w mcr.microsoft.com/playwright:v1.66.0-noble \
//   sh -c 'npm ci && npx playwright test visual --update-snapshots'
import { test, expect, guestWithPet } from './fixtures';

test.skip(process.platform !== 'linux', 'baselines are rendered on Linux');
test.skip(({ browserName }) => browserName !== 'chromium', 'baselines are Chromium renders');

for (const path of ['/add-pet', '/breeds', '/care-guides', '/your-data', '/no-such-page']) {
  test(`looks the same: ${path}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await guestWithPet(page, { name: 'Mo' });
    await page.goto(`.${path}`);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page).toHaveScreenshot(`${path.slice(1)}.png`, { fullPage: true, animations: 'disabled', maxDiffPixelRatio: 0.01 });
  });
}
