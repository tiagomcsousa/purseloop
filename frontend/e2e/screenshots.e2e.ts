import { expect, Page, test } from '@playwright/test';
import { useExampleApi } from './example-api';
import { errorsOf, signIn } from './sign-in';

test('every screen fits and has no errors', async ({ page }, { project }) => {
  test.setTimeout(90_000);
  const errors = errorsOf(page);
  const summary = page.locator('pl-summary');
  const form = page.locator('pl-entry-form');
  const settings = page.locator('pl-settings-sheet');

  async function take(name: string): Promise<void> {
    // Ionic and our own transitions take up to 0.3 seconds.
    await page.waitForTimeout(600);
    await page.screenshot({ path: `screenshots/${name}-${project.name}.png` });
    expect(await tooWide(page), name).toEqual([]);
  }
  async function close(sheet: typeof form): Promise<void> {
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(sheet).toBeHidden();
  }
  const open = (label: string) =>
    page.locator('pl-round-button').getByRole('button', { name: label }).click();

  await useExampleApi(page);
  await signIn(page);
  await expect(summary.getByText('Housing')).toBeVisible();
  await take('home-spent');
  await summary.getByRole('button', { name: 'Earned' }).click();
  await take('home-earned');
  await summary.getByRole('button', { name: 'Balance' }).click();
  await take('home-balance');
  await page.locator('pl-period-picker').getByRole('button').first().click();
  await take('home-period');
  await page.keyboard.press('Escape');

  await open('Expense');
  await take('form-expense');
  await form.getByLabel('Amount', { exact: true }).fill('1234567.89');
  await form.getByRole('button', { name: 'Groceries' }).click();
  await take('form-expense-filled');
  await form.getByRole('button', { name: 'Other day' }).click();
  await take('form-calendar');
  await form.getByRole('button', { name: 'Cancel' }).click();
  await form.getByRole('button', { name: 'Income' }).click();
  await take('form-income');
  await close(form);

  await page.locator('pl-entry-row').first().click();
  await form.getByRole('button', { name: 'Delete' }).click();
  await take('form-delete');
  await close(form);

  await open('Categories');
  await take('categories');
  await close(page.locator('pl-categories-sheet'));

  await open('Export');
  const exporting = page.locator('pl-export-sheet');
  await expect(exporting.getByRole('button', { name: 'Export 2 entries' })).toBeEnabled();
  await take('export');
  await exporting.getByRole('button', { name: 'Year' }).click();
  await exporting.getByRole('button', { name: 'Incomes' }).click();
  await exporting.getByRole('button', { name: 'CSV' }).click();
  await take('export-year');
  await close(exporting);

  await page.getByRole('button', { name: 'Settings' }).click();
  await take('settings');
  await settings.getByRole('button', { name: 'Default currency' }).click();
  await take('settings-currency');
  await settings.getByRole('button', { name: 'Back' }).click();
  await close(settings);

  const section = page.locator('pl-section-switch');
  await section.getByRole('button', { name: 'Household' }).click();
  await take('household-none');
  await page.getByRole('button', { name: 'Create a household' }).click();
  const creation = page.locator('pl-household-form');
  await creation.getByLabel('Your name').fill('Ana');
  await take('household-form');
  await creation.getByRole('button', { name: 'Create a household' }).click();
  await expect(creation).toBeHidden();
  // The message covers the bottom of the screen.
  await expect(page.locator('ion-toast')).toHaveCount(0, { timeout: 10_000 });
  await take('household-new');
  await page.getByRole('button', { name: 'Settings' }).click();
  await take('settings-household');
  await settings.getByRole('button', { name: 'Your name' }).click();
  await take('settings-name');
  expect(errors).toEqual([]);
});

/** The page and every sheet whose content is wider than itself. */
function tooWide(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('html, .ion-content-scroll-host'))
      .filter((element) => element.scrollWidth > element.clientWidth)
      .map((element) => element.tagName.toLowerCase()),
  );
}
