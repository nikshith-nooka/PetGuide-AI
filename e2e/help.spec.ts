// The help assistant in Settings answers about PetGuide from its own text, offline, says so when it can't, sends an
// emergency to a vet, and links to the issue tracker.
import { test, expect, guestWithPet } from './fixtures';

test('help assistant: grounded answers, no made-up ones, emergency first, report link', async ({ page, context, allowErrors }) => {
  allowErrors(/^Failed to load resource: net::ERR_INTERNET_DISCONNECTED$/); // Settings checks the saved model sizes
  let dialogs = 0;
  page.on('dialog', d => { dialogs++; d.dismiss(); });
  await guestWithPet(page, { name: 'Mo' });
  await page.goto('./settings');
  const help = page.getByRole('region', { name: 'Help with PetGuide' });
  await context.setOffline(true);
  await help.getByLabel('Question about PetGuide').fill('How can I export everything I entered?');
  await help.getByRole('button', { name: 'Ask' }).click();
  await expect(help.getByText('Back up or export my data')).toBeVisible();
  await help.getByLabel('Question about PetGuide').fill('what is the capital of France');
  await help.getByRole('button', { name: 'Ask' }).click();
  await expect(help.getByText(/I can only answer questions about PetGuide itself/)).toBeVisible();
  await help.getByLabel('Question about PetGuide').fill('<img src=x onerror=alert(1)><script>alert(2)</script>');
  await help.getByRole('button', { name: 'Ask' }).click();
  expect(dialogs).toBe(0);
  await help.getByLabel('Question about PetGuide').fill('my dog is not breathing');
  await help.getByRole('button', { name: 'Ask' }).click();
  await expect(help.getByText('This sounds like an emergency.')).toBeVisible();
  await expect(help.getByRole('link', { name: 'Report a problem' })).toHaveAttribute('href', 'https://github.com/nikshith-nooka/PetGuide-AI/issues/new');
  await context.setOffline(false);
});
