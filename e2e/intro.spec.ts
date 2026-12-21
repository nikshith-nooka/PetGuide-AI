// The intro is frozen (scripts/check.ts guards its files). Here it is checked as the browser renders it: the same DOM,
// the same video and poster bytes, and the video actually plays before "Get Started" moves on.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';

const guarded = readFileSync(new URL('../scripts/check.ts', import.meta.url), 'utf8');
const hashOf = (file: string) => guarded.match(new RegExp(`'${file.replace(/[./]/g, '\\$&')}': '([0-9a-f]{64})'`))![1];

test('the intro plays, unchanged, then continues into the app', async ({ page, request }) => {
  await page.goto('./');
  const video = page.locator('video');
  await expect(video).toHaveAttribute('autoplay', '');
  await expect(video).toHaveAttribute('loop', '');
  await expect(video).toHaveAttribute('playsinline', '');
  await expect(video).toHaveAttribute('poster', /media\/welcome-poster\.jpg$/);
  await expect(video.locator('source')).toHaveAttribute('src', /media\/welcome\.mp4$/);
  expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(true);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('PetGuide AI');
  await expect(page.getByText('Your AI companion for pet wellness.')).toBeVisible();
  await expect(page.locator('.animate-fade-in')).toHaveCSS('animation-name', 'fade-in');
  // The video has a fixed box (the whole screen) before it loads, so nothing shifts when its size arrives (CLS).
  const vp = page.viewportSize()!;
  expect(await video.boundingBox()).toEqual({ x: 0, y: 0, width: vp.width, height: vp.height });

  // It plays: time moves on and frames are decoded.
  const t0 = await video.evaluate((v: HTMLVideoElement) => v.currentTime);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState >= 2 && v.currentTime > 0), { timeout: 15_000 }).toBe(true);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(t0);

  // The served media are byte for byte the guarded files.
  for (const [attr, file] of [['src', 'public/media/welcome.mp4'], ['poster', 'public/media/welcome-poster.jpg']] as const) {
    const url = attr === 'src' ? await video.evaluate((v: HTMLVideoElement) => v.currentSrc) : await video.getAttribute('poster');
    const body = await (await request.get(new URL(url!, page.url()).href)).body();
    expect(createHash('sha256').update(body).digest('hex'), file).toBe(hashOf(file));
  }

  await page.getByRole('button', { name: 'Get Started' }).click();
  await expect(page.getByRole('heading', { name: 'Who are we looking after?' })).toBeVisible();
  await expect(video).toHaveCount(0);
});
