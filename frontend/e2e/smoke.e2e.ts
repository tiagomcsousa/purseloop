import { readFile } from 'node:fs/promises';
import { expect, Page, test } from '@playwright/test';
import { errorsOf, signIn } from './sign-in';
import { BACKEND } from './smoke-backend';

async function add(page: Page, kind: string, category: string, amount: string): Promise<void> {
  await page.locator('pl-round-button').getByRole('button', { name: kind }).click();
  const form = page.locator('pl-entry-form');
  await form.getByLabel('Amount', { exact: true }).fill(amount);
  await form.getByRole('button', { name: category }).click();
  await form.getByRole('button', { name: 'Add €' }).click();
  await expect(form).toBeHidden();
}

test('entries and a household reach the database', async ({ page }) => {
  const errors = errorsOf(page);
  await page.route('**/api/**', async (route) => {
    const { pathname, search } = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: BACKEND + pathname + search }) });
  });
  await signIn(page);

  await add(page, 'Expense', 'Groceries', '12.50');
  await add(page, 'Income', 'Salary', '100');
  await page.reload();

  const summary = page.locator('pl-summary');
  await expect(summary.getByRole('button', { name: 'Spent' })).toContainText('€12.50');
  await expect(summary.getByRole('button', { name: 'Balance' })).toContainText('+€87.50');
  await expect(summary.getByRole('button', { name: 'Groceries, €12.50, 100%' })).toBeVisible();
  await summary.getByRole('button', { name: 'Earned' }).click();
  await expect(summary.getByRole('button', { name: 'Salary, €100.00, 100%' })).toBeVisible();
  await expect(page.locator('pl-entry-row')).toHaveCount(2);

  await page.locator('pl-round-button').getByRole('button', { name: 'Export' }).click();
  await page.getByRole('button', { name: 'Everything' }).click();
  await page.getByRole('button', { name: 'CSV' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export 2 entries' }).click();
  const file = await (await download).path();
  const lines = (await readFile(file, 'utf8'))
    .split('\r\n')
    .map((line) => line.split(',').slice(1));
  expect(lines.slice(1, 3)).toEqual([
    ['Income', 'Salary', '', '', '100.00', 'EUR'],
    ['Expense', 'Groceries', '', '', '-12.50', 'EUR'],
  ]);

  await page.getByRole('button', { name: 'Household' }).click();
  await page.getByRole('button', { name: 'Create a household' }).click();
  const household = page.locator('pl-household-form');
  await household.getByLabel('Your name').fill('Ana');
  await household.getByRole('button', { name: 'Create a household' }).click();
  await expect(household).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: 'Household' }).click();
  await expect(page.locator('pl-household-members')).toContainText('Ana');
  expect(errors).toEqual([]);
});
