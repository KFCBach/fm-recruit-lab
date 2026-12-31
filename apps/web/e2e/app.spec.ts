import { expect, test, type Page } from '@playwright/test';

const go = (page: Page, screen: string) => page.evaluate((s) => { window.location.hash = s; }, screen);

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => { throw error; });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/');
  for (const [name, count] of [['My squad', 26], ['League', 520], ['Shortlist', 40]] as const) {
    const section = page.getByRole('region', { name, exact: true });
    await section.getByRole('button', { name: 'Use sample' }).click();
    await expect(section.getByText(`${count} players`, { exact: true })).toBeVisible();
  }
});

test('goes from import to filtered candidates', async ({ page }) => {
  await go(page, 'settings');
  await expect(page.getByLabel('Transfer budget (€)')).toBeVisible();
  await go(page, 'squad');
  await expect(page.getByRole('heading', { name: 'Where to strengthen' })).toBeVisible();
  await page.locator('summary', { hasText: 'DM 1' }).click();
  await expect(page.getByText('Best alternatives').filter({ visible: true })).toBeVisible();
  await go(page, 'recruit');
  await expect(page.getByRole('button', { name: 'Compare with starter' }).first()).toBeVisible();
  const cards = page.locator('li h3 + p');
  const shortlistOnly = await cards.count();
  await page.getByRole('button', { name: 'Add to scouting' }).first().click();
  await page.getByRole('button', { name: 'Compare with starter' }).first().click();
  await expect(page.getByRole('columnheader', { name: 'League average' })).toBeVisible();
  await page.reload();
  await page.getByText('My lists (1)').click();
  await expect(page.getByRole('region', { name: 'To scout' }).getByRole('listitem')).toHaveCount(1);
  await page.getByText('Filters', { exact: true }).click();
  await page.getByLabel('Include league players').check();
  await expect.poll(() => cards.count()).toBeGreaterThan(shortlistOnly);
  await page.getByLabel('Oldest age').fill('24');
  await expect.poll(async () => (await cards.allInnerTexts()).every((t) => parseInt(t, 10) <= 24)).toBe(true);
  expect(await cards.count()).toBeGreaterThan(0);
});

test('a custom role can be made and deleted, and data survives a reload', async ({ page }) => {
  await go(page, 'tactic');
  const role = page.getByLabel('Role', { exact: true }).first();
  await page.getByRole('button', { name: 'Edit role weights' }).first().click();
  await page.getByLabel('Role name').fill('My Role');
  await page.getByRole('button', { name: 'Save as new role' }).click();
  await expect(role.locator('option:checked')).toHaveText('My Role');
  await page.reload();
  await expect(role.locator('option:checked')).toHaveText('My Role');
  await page.getByRole('button', { name: 'Edit role weights' }).first().click();
  await page.getByRole('button', { name: 'Delete role' }).click();
  await expect(role.locator('option', { hasText: 'My Role' })).toHaveCount(0);
  await page.reload();
  await go(page, 'squad');
  await expect(page.getByRole('heading', { name: 'Where to strengthen' })).toBeVisible();
});

test('attributes and stats can be combined', async ({ page }) => {
  await go(page, 'import');
  await page.getByText('Columns to add in FM27').click();
  await expect(page.getByText('Non Penalty Expected Goals per 90')).toBeVisible();
  await go(page, 'settings');
  await page.getByLabel('Rate players on').selectOption({ label: 'Attributes and stats' });
  await go(page, 'recruit');
  await page.getByRole('button', { name: 'Compare with starter' }).first().click();
  const table = page.getByRole('table').first();
  await expect(table.getByRole('row').filter({ hasText: /per 90|%/ }).first()).toBeVisible();
  await expect(table.getByText(/^In possession:/)).toBeVisible();
});
