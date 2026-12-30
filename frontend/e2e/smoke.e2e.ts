import { readFile } from 'node:fs/promises';
import { expect, Page, test } from '@playwright/test';
import { errorsOf, signIn, signInFromWelcome } from './sign-in';
import { BACKEND } from './smoke-backend';

async function add(page: Page, kind: string, category: string, amount: string): Promise<void> {
  await page.locator('pl-round-button').getByRole('button', { name: kind }).click();
  const form = page.locator('pl-entry-form');
  await form.getByLabel('Amount', { exact: true }).fill(amount);
  await form.getByRole('button', { name: category }).click();
  await form.getByRole('button', { name: 'Add €' }).click();
  await expect(form).toBeHidden();
}

/** Every row of a CSV file of everything, without the date. */
async function exportCsv(page: Page, entries: number): Promise<string[][]> {
  await page.locator('pl-round-button').getByRole('button', { name: 'Export' }).click();
  const sheet = page.locator('pl-export-sheet');
  await sheet.getByRole('button', { name: 'Everything' }).click();
  await sheet.getByRole('button', { name: 'CSV' }).click();
  const download = page.waitForEvent('download');
  await sheet.getByRole('button', { name: `Export ${entries} entries` }).click();
  const file = await (await download).path();
  await expect(sheet).toBeHidden();
  return (await readFile(file, 'utf8'))
    .trimEnd()
    .split('\r\n')
    .map((line) => line.split(',').slice(1));
}

async function useTestBackend(page: Page): Promise<void> {
  await page.route('**/api/**', async (route) => {
    const { pathname, search } = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: BACKEND + pathname + search }) });
  });
}

test('entries and a household with two members reach the database', async ({ browser, page }) => {
  const errors = errorsOf(page);
  await useTestBackend(page);
  await signIn(page);

  await add(page, 'Expense', 'Groceries', '12.50');
  await add(page, 'Income', 'Salary', '100');
  await page.reload();

  const summary = page.locator('pl-summary-view');
  const section = page.locator('pl-section-switch');
  await expect(summary.getByRole('button', { name: 'Spent' })).toContainText('€12.50');
  await expect(summary.getByRole('button', { name: 'Balance' })).toContainText('+€87.50');
  await expect(summary.getByRole('button', { name: 'Groceries, €12.50, 100%' })).toBeVisible();
  await summary.getByRole('button', { name: 'Earned' }).click();
  await expect(summary.getByRole('button', { name: 'Salary, €100.00, 100%' })).toBeVisible();
  await expect(page.locator('pl-entry-row')).toHaveCount(2);

  expect((await exportCsv(page, 2)).slice(1)).toEqual([
    ['Income', 'Salary', '', '', '100.00', 'EUR'],
    ['Expense', 'Groceries', '', '', '-12.50', 'EUR'],
  ]);

  await section.getByRole('button', { name: 'Household' }).click();
  await page.getByRole('button', { name: 'Create a household' }).click();
  const household = page.locator('pl-household-form');
  await household.getByLabel('Your name').fill('Ana');
  await household.getByRole('button', { name: 'Create a household' }).click();
  await expect(household).toBeHidden();
  await page.reload();
  await section.getByRole('button', { name: 'Household' }).click();
  await expect(page.locator('pl-household-members')).toContainText('Ana');

  await page.getByRole('button', { name: 'Invite someone' }).click();
  const members = page.locator('pl-members-sheet');
  await members.getByRole('button', { name: 'Create a link' }).click();
  const link = await members.getByLabel('Invitation link').inputValue();

  const brunosBrowser = await browser.newContext();
  const bruno = await brunosBrowser.newPage();
  const brunosErrors = errorsOf(bruno);
  await useTestBackend(bruno);
  await bruno.goto(link);
  await expect(bruno.getByText('Sign in to see your invitation.')).toBeVisible();
  await signInFromWelcome(bruno, 'bruno');
  await expect(bruno.getByRole('heading', { name: 'Join “Home”' })).toBeVisible();
  expect(bruno.url()).not.toContain('#');
  await bruno.getByLabel('Your name').fill('Bruno');
  await bruno.getByRole('button', { name: 'Join' }).click();
  await expect(bruno.locator('pl-household-members')).toContainText('Ana');
  await expect(bruno.locator('pl-household-members')).toContainText('Bruno');
  await bruno.goto(link);
  await expect(bruno.getByText('You are already in this household.')).toBeVisible();
  // The browser itself reports the refused request of the used link.
  expect(brunosErrors.filter((error) => !error.includes('409'))).toEqual([]);
  await brunosBrowser.close();

  await page.reload();
  await section.getByRole('button', { name: 'Household' }).click();
  await expect(page.locator('pl-household-members')).toContainText('Bruno');

  await page.locator('pl-round-button').getByRole('button', { name: 'Expense' }).click();
  const form = page.locator('pl-entry-form');
  await form.getByLabel('Amount', { exact: true }).fill('10.01');
  await form.getByRole('button', { name: 'Bills' }).click();
  await form.getByRole('group', { name: 'Paid by' }).getByRole('button', { name: 'Bruno' }).click();
  await expect(form.getByRole('checkbox', { name: 'Bruno' })).toContainText('€5.01');
  await form.getByRole('button', { name: 'Add €' }).click();
  await expect(form).toBeHidden();
  await page.reload();
  await section.getByRole('button', { name: 'Household' }).click();
  const expense = page.locator('pl-entry-row');
  await expect(expense).toHaveCount(1);
  await expect(expense).toContainText('Paid by Bruno · your share €5.00');
  await expect(summary).toContainText('Spent together €10.01');
  await summary.getByRole('button', { name: 'Bills, €10.01, 100%' }).click();
  await expect(page.getByRole('button', { name: 'Clear filter: Bills' })).toBeVisible();
  await expect(expense).toHaveCount(1);
  await expense.click();
  await expect(form.getByText('Added by Ana')).toBeVisible();
  await form.getByRole('button', { name: 'Percentages' }).click();
  await form.getByLabel('Share of Ana').fill('60');
  await expect(form.getByLabel('Share of Bruno')).toHaveValue('40');
  await form.getByRole('button', { name: 'Save €' }).click();
  await expect(form).toBeHidden();
  await expect(expense).toContainText('your share €6.00');
  await expense.click();
  await expect(form.getByLabel('Share of Ana')).toHaveValue('60');
  await form.getByRole('button', { name: 'Close' }).click();
  await expect(form).toBeHidden();

  const toSettle = page.locator('pl-to-settle');
  await expect(toSettle).toContainText('You owe Bruno');
  await expect(toSettle).toContainText('€6.00 to pay');
  await page.locator('pl-round-button').getByRole('button', { name: 'Settle up' }).click();
  const settling = page.locator('pl-settle-sheet');
  await expect(settling.getByLabel('Amount', { exact: true })).toHaveValue('6.00');
  await expect(settling.getByRole('status')).toContainText('All settled');
  await settling.getByLabel('Amount', { exact: true }).fill('2');
  await expect(settling.getByRole('status')).toContainText('You owe Bruno €4.00');
  await settling.getByRole('button', { name: 'Record €' }).click();
  await expect(settling).toBeHidden();
  await expect(toSettle).toContainText('€4.00 to pay');
  await page.reload();
  await expect(page.getByLabel('Something is left to settle')).toBeVisible();
  await section.getByRole('button', { name: 'Household' }).click();
  const transfer = page.locator('pl-transfer-row');
  await expect(transfer).toContainText('You paid Bruno');
  await expect(summary).toContainText('Spent together €10.01');
  await transfer.click();
  await settling.getByLabel('Amount', { exact: true }).fill('6');
  await settling.getByRole('button', { name: 'Save €' }).click();
  await expect(settling).toBeHidden();
  await expect(toSettle).toContainText('All settled');

  await section.getByRole('button', { name: 'Personal' }).click();
  await expect(summary.getByRole('button', { name: 'Spent' })).toContainText('€18.50');
  await expect(summary.getByRole('button', { name: 'Bills, €6.00, 32%' })).toBeVisible();
  await expect(transfer).toContainText('You paid Bruno');
  await page.locator('pl-share-row').getByRole('button').click();
  await form.getByLabel('Amount', { exact: true }).fill('20');
  await form.getByRole('button', { name: 'Save €' }).click();
  await expect(form).toBeHidden();
  await expect(summary.getByRole('button', { name: 'Spent' })).toContainText('€24.50');
  await section.getByRole('button', { name: 'Household' }).click();

  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.locator('pl-settings-sheet');
  await settings.getByRole('button', { name: 'Usual split' }).click();
  await settings.getByRole('button', { name: 'Percentages' }).click();
  await settings.getByLabel('Share of Ana').fill('70');
  await settings.getByRole('button', { name: 'Save' }).click();
  await expect(settings.getByText('Ana 70% · Bruno 30%')).toBeVisible();
  const account = settings.getByRole('switch', { name: /^Shared account/ });
  await account.click();
  await expect(account).toBeChecked();
  await settings.getByRole('button', { name: 'Close' }).click();
  await expect(settings).toBeHidden();
  await page.reload();
  await section.getByRole('button', { name: 'Household' }).click();
  await page.locator('pl-round-button').getByRole('button', { name: 'Expense' }).click();
  await expect(form.getByLabel('Share of Ana')).toHaveValue('70');
  await form.getByLabel('Amount', { exact: true }).fill('100');
  await form.getByRole('button', { name: 'Bills' }).click();
  await form.getByRole('button', { name: 'Shared account' }).click();
  await form.getByRole('button', { name: 'Add €' }).click();
  await expect(form).toBeHidden();
  await expect(expense.filter({ hasText: 'Shared account ·' })).toHaveCount(1);
  await expect(toSettle).toContainText('Ana and Bruno still need to add to the shared account');
  await page.locator('pl-round-button').getByRole('button', { name: 'Settle up' }).click();
  await expect(settling.getByLabel('Amount', { exact: true })).toHaveValue('76.00');
  await settling.getByRole('button', { name: 'Record €' }).click();
  await expect(settling).toBeHidden();
  await expect(toSettle).toContainText('Bruno still needs to add to the shared account');

  await page.locator('pl-round-button').getByRole('button', { name: 'Settle up' }).click();
  await settling.getByRole('button', { name: 'Record €' }).click();
  await expect(settling).toBeHidden();
  await expect(toSettle).toContainText('All settled');
  await page.getByRole('button', { name: 'Members and invitations' }).click();
  await members.getByRole('button', { name: 'Remove Bruno' }).click();
  await members.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(members.getByRole('button', { name: 'Remove Bruno' })).toBeHidden();
  await members.getByRole('button', { name: 'Close' }).click();
  await expect(members).toBeHidden();
  await expense.filter({ hasText: 'Shared account ·' }).click();
  await expect(page.locator('pl-locked-record')).toContainText('Bruno');
  await page.locator('pl-locked-record').getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('pl-locked-record')).toBeHidden();

  // Bruno's name stays in the file after leaving.
  expect(await exportCsv(page, 2)).toEqual([
    [
      'Category',
      'Where',
      'Note',
      'Amount',
      'Currency',
      'Paid by',
      'Share of Ana',
      'Share of Bruno',
    ],
    ['Bills', '', '', '100.00', 'EUR', 'Shared account', '70.00', '30.00'],
    ['Bills', '', '', '20.00', 'EUR', 'Bruno', '12.00', '8.00'],
  ]);
  await section.getByRole('button', { name: 'Personal' }).click();
  expect((await exportCsv(page, 4)).slice(1)).toEqual([
    ['Expense', 'Bills', '', '', '-70.00', 'EUR', 'Household'],
    ['Expense', 'Bills', '', '', '-12.00', 'EUR', 'Household'],
    ['Income', 'Salary', '', '', '100.00', 'EUR', 'Personal'],
    ['Expense', 'Groceries', '', '', '-12.50', 'EUR', 'Personal'],
  ]);

  await expense.filter({ hasText: 'Groceries' }).click();
  await form.getByRole('switch', { name: 'Share with household' }).click();
  await expect(form.getByRole('checkbox', { name: 'Ana' })).toContainText('€12.50');
  await form.getByRole('button', { name: 'Share €' }).click();
  await expect(form).toBeHidden();
  await page.reload();
  await expect(page.locator('pl-share-row').filter({ hasText: 'Groceries' })).toHaveCount(1);
  await expect(expense).toHaveCount(1);
  await section.getByRole('button', { name: 'Household' }).click();
  await expect(expense.filter({ hasText: 'Groceries' })).toContainText('your share €12.50');

  await section.getByRole('button', { name: 'Personal' }).click();
  const spent = summary.getByRole('button', { name: 'Spent' });
  await expect(spent).toContainText('€94.50');
  await section.getByRole('button', { name: 'Household' }).click();
  await page.getByRole('button', { name: 'Members and invitations' }).click();
  await members.getByRole('button', { name: 'Leave household' }).click();
  await members.getByRole('button', { name: 'Yes, close it' }).click();
  await expect(members).toBeHidden();
  await page.reload();
  await expect(spent).toContainText('€94.50');
  await expect(page.locator('pl-share-row')).toHaveCount(3);
  await expect(transfer).toHaveCount(0);
  await section.getByRole('button', { name: 'Household' }).click();
  await expect(page.getByRole('button', { name: 'Create a household' })).toBeVisible();
  expect(errors).toEqual([]);
});
