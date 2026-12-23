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

test('an expense and an income reach the database and the summary', async ({ page }) => {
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
  expect(errors).toEqual([]);
});
