// Care plan to reminders: a suggestion with its reason and quoted source becomes a real reminder; the notifications
// centre offers snoozes worded for the time of day ("Today 9:00" before 9 in the morning, "Tomorrow 9:00" after).
import { test, expect, guestWithPet } from './fixtures';

test('add a reminder from the care plan, then snooze it', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-10T07:30:00Z') }); // the browser runs in UTC
  await guestWithPet(page, { name: 'Luna', breed: 'Beagle', years: 4 });

  await page.goto('care-plan');
  await expect(page.getByRole('heading', { name: "Luna's care plan" })).toBeVisible();
  const suggested = page.getByRole('region', { name: 'Suggested' });
  const teeth = suggested.getByRole('listitem').filter({ hasText: 'Daily tooth brushing' });
  await expect(teeth).toContainText('Because');
  await expect(teeth.locator('q')).not.toBeEmpty(); // the sentence it is quoted from
  await teeth.getByRole('button', { name: 'Add reminder' }).click();
  await expect(page.getByText('Added to reminders', { exact: true })).toBeVisible();
  await expect(page.getByText(/Brush Luna's teeth, first one Tue, Mar 10/)).toBeVisible();
  await expect(teeth).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Already in place' })).toContainText('Daily tooth brushing · you added it from the plan');

  await page.goto('reminders');
  const scheduled = page.getByRole('region', { name: 'Scheduled' });
  await expect(scheduled.getByText("Brush Luna's teeth")).toBeVisible();
  await expect(scheduled.getByText(/Tue, Mar 10.*grooming, every day/)).toBeVisible();

  // 07:30: the morning snooze is later today.
  await page.goto('notifications');
  const today = page.getByRole('region', { name: /^Today/ });
  const row = today.getByRole('listitem').filter({ hasText: "Brush Luna's teeth" });
  await expect(row.getByRole('button', { name: "Snooze 1 h: snooze Brush Luna's teeth until an hour from now" })).toHaveText('Snooze 1 h');
  const morning = row.getByRole('button', { name: "Today 9:00 AM: snooze Brush Luna's teeth until 9:00 AM this morning" });
  await expect(morning).toHaveText('Today 9:00 AM');
  await morning.click();
  await expect(page.getByText('Snoozed')).toBeVisible();
  await expect(page.getByText(/Back Tue,? 09:00 AM/)).toBeVisible();

  // 21:30 the same day: the reminder (now due at 9:00) is overdue, and the morning snooze is tomorrow.
  await page.clock.setSystemTime(new Date('2026-03-10T21:30:00Z'));
  await page.reload();
  const overdue = page.getByRole('region', { name: /^Overdue/ });
  const late = overdue.getByRole('listitem').filter({ hasText: "Brush Luna's teeth" });
  await expect(late.getByRole('button', { name: /^Tomorrow 9:00 AM: snooze Brush Luna's teeth \(overdue\) until 9:00 AM tomorrow morning$/ })).toHaveText('Tomorrow 9:00 AM');
  await late.getByRole('button', { name: 'Mark done' }).click();
  await expect(page.getByText('Marked as done')).toBeVisible();
  await expect(late).toHaveCount(0);
});
