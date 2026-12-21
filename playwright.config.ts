// End-to-end tests (e2e/) against the production build: `vite build` then `vite preview`, so the Content Security
// Policy and the service worker are the real ones. BASE_PATH works as for the build (CI uses /PetGuide-AI/).
// Usage: npx playwright install chromium && npm run e2e
import { defineConfig, devices } from '@playwright/test';

const base = `/${(process.env.BASE_PATH ?? '/').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
const port = Number(process.env.E2E_PORT || 4632);

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'reports/junit-e2e.xml' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}${base}`,
    locale: 'en-US',
    timezoneId: 'UTC',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    // Every journey again on a phone: bottom tab bar, touch, a 412 px screen.
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    // Firefox runs in CI only (the e2e-firefox job): the local Playwright Firefox can't start on the dev Mac.
    ...(process.env.PW_FIREFOX ? [{ name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } }] : []),
  ],
  webServer: {
    command: `npm run build && node node_modules/vite/bin/vite.js preview --port ${port} --strictPort`,
    url: `http://localhost:${port}${base}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
