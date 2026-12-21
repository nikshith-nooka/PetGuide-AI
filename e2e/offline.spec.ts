// Offline: after the first visit the service worker has the whole app. Then the server is stopped and the browser goes
// offline, and deep links, reloads, the pet's data and the symptom checker still work.
// This test runs its own `vite preview` of the same build, so it can stop it.
import { spawn } from 'node:child_process';
import { test, expect, addPet } from './fixtures';

const base = `/${(process.env.BASE_PATH ?? '/').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');

test('deep links and data work offline after the first visit', async ({ page, context, allowErrors }, info) => {
  test.skip(info.project.name === 'firefox', "Playwright's Firefox runs with service workers turned off, so there is no offline cache to test");
  test.setTimeout(120_000);
  const port = 4700 + info.parallelIndex + (info.project.name === 'mobile' ? 50 : 0);
  const url = `http://localhost:${port}${base}`;
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
  try {
    await expect.poll(() => fetch(url).then(r => r.ok, () => false), { timeout: 30_000 }).toBe(true);
    await page.goto(url);
    // Wait until the service worker is active and has cached every file on its list.
    await expect.poll(() => page.evaluate(async () => {
      const want = JSON.parse((await (await fetch('sw.js')).text()).match(/self.__PRECACHE = (\[.*?\]);/)![1]).length;
      const reg = await navigator.serviceWorker.getRegistration();
      const name = (await caches.keys()).find(n => n.startsWith('petguide-shell-'));
      const have = name ? (await (await caches.open(name)).keys()).length : 0;
      return !!reg?.active && have >= want;
    }), { timeout: 90_000 }).toBe(true);

    await page.getByRole('button', { name: 'Get Started' }).click();
    await addPet(page, { name: 'Juniper', breed: 'Beagle', weight: '10' });
  } finally {
    server.kill('SIGTERM');
  }
  await expect.poll(() => fetch(url).then(() => 'up', () => 'down')).toBe('down');
  await context.setOffline(true);
  allowErrors(/^Failed to load resource: net::ERR_(FAILED|INTERNET_DISCONNECTED)$/);

  await page.goto(`${url}health-log`);
  await expect(page.getByRole('heading', { name: 'Health records', level: 1 })).toBeVisible();
  await expect(page.getByText("Juniper's medicines, vaccinations, vet visits and meals")).toBeVisible();

  await page.goto(`${url}pet-profile`);
  await expect(page.locator('#weight')).toContainText('10.0 kg');
  await page.reload();
  await expect(page.locator('#weight')).toContainText('10.0 kg');

  await page.goto(`${url}symptom-checker`);
  await page.getByLabel('Describe the symptoms').fill('vomiting since this morning and very tired');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('h3')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Past checks (1)' })).toBeVisible();

  await page.goto(`${url}breeds`);
  await expect(page.getByRole('status').filter({ hasText: /breeds?\./ })).toHaveText(/^58 breeds\./);
});

test.describe('without the offline cache', () => {
  test.use({ serviceWorkers: 'block' });

  test('a screen that cannot be fetched shows a reload message, not a blank page', async ({ page, allowErrors }) => {
    allowErrors(/./); // the failed download and React's own report of it
    await page.goto('./');
    await page.route(/assets\/Onboarding-/, r => r.abort());
    await page.getByRole('button', { name: 'Get Started' }).click();
    await expect(page.getByRole('heading', { name: "This screen didn't load" })).toBeVisible();
    await page.unroute(/assets\/Onboarding-/);
    await page.getByRole('button', { name: 'Reload' }).click();
    await expect(page.getByRole('heading', { name: 'Who are we looking after?' })).toBeVisible();
  });
});
