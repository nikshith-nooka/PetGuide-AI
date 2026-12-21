// axe on every screen (and the 404), light and dark: no serious or critical WCAG 2.x A/AA issue. Reduced motion, so
// fade-ins don't make axe measure half-transparent text.
import AxeBuilder from '@axe-core/playwright';
import { PATHS } from '../lib/routes';
import { test, expect, guestWithPet } from './fixtures';

for (const colorScheme of ['light', 'dark'] as const) {
  test(`axe: every screen, ${colorScheme}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await guestWithPet(page, { name: 'Mo' });
    const found: string[] = [];
    for (const path of [...Object.values(PATHS), '/no-such-page']) {
      await page.goto(`.${path}`);
      await expect(page.locator('h1').first()).toBeVisible();
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      for (const v of r.violations) if (v.impact === 'serious' || v.impact === 'critical') found.push(`${path}: ${v.id} ${v.nodes.map(n => n.target).join(', ')}`);
    }
    expect(found).toEqual([]);
  });
}
