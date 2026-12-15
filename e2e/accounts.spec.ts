// Local accounts: sign up, log out, three wrong passwords start the wait, then the right one logs in.
import { test, expect, addPet } from './fixtures';

test('sign up, wrong-password backoff, sign in', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./');
  await page.getByRole('button', { name: 'Get Started' }).click();

  await page.getByLabel('Your name').fill('Sam Rivera');
  await page.getByLabel('Email').fill('sam@example.com');
  await page.getByLabel('Password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).last().click();
  await expect(page.getByText(/at least 8 characters/i).first()).toBeVisible();
  await page.getByLabel('Password').fill('correct horse battery');
  await page.getByRole('button', { name: 'Create account' }).last().click();
  await expect(page.getByRole('heading', { name: 'Who are we looking after?' })).toBeVisible();
  await addPet(page, { name: 'Pepper' });

  await page.goto('settings');
  await expect(page.getByText('Signed in as sam@example.com')).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

  const email = page.getByLabel('Email'), password = page.getByLabel('Password');
  const logIn = page.locator('form').getByRole('button', { name: 'Log in' });
  const error = page.getByRole('alert');
  await email.fill('sam@example.com');
  for (let i = 0; i < 3; i++) {
    await password.fill(`wrong password ${i}`);
    await logIn.click();
    await expect(error).toHaveText("That email and password don't match an account on this device.");
    await expect(logIn).toBeEnabled();
  }
  // The fourth try is refused before any password is checked, even the right one.
  await password.fill('correct horse battery');
  await logIn.click();
  await expect(error).toHaveText(/Too many wrong passwords\. Try again in [1-5] seconds\./);
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

  // After the 5 second wait, the right password logs in to this account's own pets.
  await page.waitForTimeout(5_500);
  await logIn.click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: /Pepper/ }).filter({ visible: true }).first()).toBeVisible();
});
