import { expect, Page, test } from '@playwright/test';
import { INVITATION_LINK, useExampleApi, USED_LINK } from './example-api';
import { errorsOf, signIn } from './sign-in';

test('every screen fits and has no errors', async ({ page }, { project }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);
  const summary = page.locator('pl-summary-view');
  const form = page.locator('pl-entry-form');
  const settings = page.locator('pl-settings-sheet');

  async function take(name: string): Promise<void> {
    // Ionic and our own transitions take up to 0.3 seconds.
    await page.waitForTimeout(600);
    await page.screenshot({ path: `screenshots/${name}-${project.name}.png` });
    expect(await tooWide(page), name).toEqual([]);
  }
  async function close(sheet: typeof form): Promise<void> {
    await sheet.getByRole('button', { name: 'Close', exact: true }).click();
    const discard = page.locator('ion-alert').getByRole('button', { name: 'Discard' });
    await expect(discard.or(page.locator('body:not(:has(ion-modal))'))).toBeVisible();
    if (await discard.isVisible()) await discard.click();
    await expect(sheet).toBeHidden();
  }
  const open = (label: string) =>
    page.locator('pl-round-button').getByRole('button', { name: label }).click();

  const example = await useExampleApi(page);
  await page.goto(INVITATION_LINK);
  await expect(page.getByText('Sign in to see your invitation.')).toBeVisible();
  await take('welcome-invited');
  await page.evaluate(() => sessionStorage.clear());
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
  example.alone = false;
  await page.getByRole('button', { name: 'Invite someone' }).click();
  const members = page.locator('pl-members-sheet');
  await expect(members.getByText('Bruno')).toBeVisible();
  await take('members');
  await members.getByRole('button', { name: 'Create a link' }).click();
  await expect(members.getByLabel('Invitation link')).toBeVisible();
  await take('members-link');
  await members
    .getByRole('button', { name: /^Cancel the link/ })
    .first()
    .click();
  await take('members-cancel');
  await members.getByRole('button', { name: 'Remove Bruno' }).click();
  await expect(members.locator('pl-unsettled')).toBeVisible();
  await take('members-unsettled');
  await members.getByRole('button', { name: 'Leave household' }).click();
  await members.getByText('Make someone else the owner first.').scrollIntoViewIfNeeded();
  await take('members-owner-first');
  await close(members);
  await take('household-members');
  await section.getByRole('button', { name: 'Personal' }).click();
  await section.getByRole('button', { name: 'Household' }).click();
  await expect(page.locator('pl-entry-row')).toHaveCount(3);
  await expect(page.locator('pl-to-settle')).toContainText('Bruno owes you');
  await take('household-expenses');
  await page.locator('pl-transfer-row').scrollIntoViewIfNeeded();
  await take('household-transfer');
  await summary.getByRole('button', { name: /^Groceries/ }).click();
  await expect(page.getByRole('button', { name: 'Clear filter: Groceries' })).toBeVisible();
  await take('household-category');
  await summary.getByRole('button', { name: /^Groceries/ }).click();
  await page.locator('pl-period-picker').getByRole('button').first().click();
  await take('household-period');
  await page.keyboard.press('Escape');
  await open('Settle up');
  const settling = page.locator('pl-settle-sheet');
  await take('settle-up');
  await settling.getByRole('button', { name: 'Bruno to Ana' }).click();
  await settling.getByLabel('Amount', { exact: true }).fill('30');
  await settling.getByText('Purseloop moves no money').scrollIntoViewIfNeeded();
  await take('settle-up-partly');
  await close(settling);
  await page.locator('pl-transfer-row').getByRole('button').click();
  await settling.getByRole('button', { name: 'Delete' }).click();
  await take('settle-delete');
  await close(settling);
  await open('Expense');
  await form.getByLabel('Amount', { exact: true }).fill('10.01');
  await form.getByRole('button', { name: 'Groceries' }).click();
  await take('household-expense-form');
  await form.getByRole('checkbox', { name: 'Ana' }).click();
  await form.getByRole('checkbox', { name: 'Bruno' }).click();
  await form.getByText('Choose at least one person.').scrollIntoViewIfNeeded();
  await take('household-expense-nobody');
  await form.getByRole('button', { name: 'Percentages' }).click();
  await form.getByLabel('Share of Ana').fill('60');
  await take('household-expense-percentages');
  await form.getByRole('button', { name: 'Amounts' }).click();
  await expect(form.getByLabel('Share of Ana')).toHaveValue('6.01');
  await form.getByLabel('Share of Ana').fill('12');
  await form.getByText('too much').scrollIntoViewIfNeeded();
  await take('household-expense-too-much');
  await close(form);
  await page.locator('pl-entry-row').first().click();
  await form.getByText('Added by Ana').scrollIntoViewIfNeeded();
  await take('household-expense-edit');
  await close(form);
  await open('Categories');
  await take('household-categories');
  await close(page.locator('pl-categories-sheet'));
  await open('Export');
  await expect(exporting.getByRole('button', { name: 'Export 3 entries' })).toBeEnabled();
  await take('household-export');
  await close(exporting);
  await page.getByRole('button', { name: 'Settings' }).click();
  await take('settings-household');
  await settings.getByRole('button', { name: 'Your name' }).click();
  await take('settings-name');
  await settings.getByRole('button', { name: 'Back' }).click();
  await settings.getByRole('button', { name: 'Usual split' }).click();
  await settings.getByRole('button', { name: 'Percentages' }).click();
  await take('settings-usual-split');
  await close(settings);
  await section.getByRole('button', { name: 'Personal' }).click();
  await expect(section.getByLabel('Something is left to settle')).toBeVisible();
  await take('home-left-to-settle');
  const shares = page.locator('pl-share-row');
  await expect(shares).toHaveCount(3);
  await page.locator('pl-transfer-row').scrollIntoViewIfNeeded();
  await take('home-shares');
  await page.locator('pl-entry-row').first().click();
  await form.getByRole('switch', { name: 'Share with household' }).scrollIntoViewIfNeeded();
  await take('share-expense-off');
  await form.getByRole('switch', { name: 'Share with household' }).click();
  await expect(form.getByRole('checkbox', { name: 'Bruno' })).toBeVisible();
  await form.getByText('The other members will see').scrollIntoViewIfNeeded();
  await take('share-expense');
  await form.getByRole('button', { name: 'Share €' }).scrollIntoViewIfNeeded();
  await take('share-expense-end');
  await close(form);
  await open('Export');
  await expect(exporting.getByRole('button', { name: 'Export 5 entries' })).toBeEnabled();
  await take('export-with-shares');
  await close(exporting);
  await summary.getByRole('button', { name: /^Pets, household category/ }).click();
  await expect(page.getByRole('button', { name: /^Clear filter: Pets/ })).toBeVisible();
  await take('home-household-category');
  await summary.getByRole('button', { name: /^Pets, household category/ }).click();
  await shares.getByRole('button', { name: /Supermarket/ }).click();
  await form.getByText('Added by Ana').scrollIntoViewIfNeeded();
  await take('home-share-expense');
  await close(form);
  example.wasReset = true;
  await section.getByRole('button', { name: 'Household' }).click();
  await expect(page.locator('pl-usual-split-notice')).toContainText('equal again');
  await take('household-usual-split-reset');
  await page.getByRole('button', { name: 'Set the usual split' }).click();
  await expect(page.locator('pl-usual-split-editor')).toBeVisible();
  await take('usual-split-sheet');
  await close(page.locator('pl-usual-split-editor'));
  example.wasReset = false;
  await page.getByRole('button', { name: 'Settings' }).click();
  const account = settings.getByRole('switch', { name: /^Shared account/ });
  await account.click();
  await expect(account).toBeChecked();
  await account.scrollIntoViewIfNeeded();
  await take('settings-shared-account');
  await close(settings);
  await section.getByRole('button', { name: 'Personal' }).click();
  await section.getByRole('button', { name: 'Household' }).click();
  await expect(page.locator('pl-transfer-row')).toHaveCount(3);
  await take('household-shared-account');
  await page.locator('pl-transfer-row').last().scrollIntoViewIfNeeded();
  await take('household-shared-account-list');
  await open('Settle up');
  await take('settle-up-shared-account');
  await close(settling);
  await page.locator('pl-entry-row').first().click();
  await form.getByRole('group', { name: 'Paid by' }).scrollIntoViewIfNeeded();
  await take('household-expense-shared-account');
  await close(form);

  example.settled = true;
  await page.getByRole('button', { name: 'Members and invitations' }).click();
  await members.getByRole('button', { name: 'Make owner: Bruno' }).click();
  await take('members-make-owner');
  await members.getByRole('button', { name: 'Cancel', exact: true }).first().click();
  await members.getByRole('button', { name: 'Remove Bruno' }).click();
  await take('members-remove');
  await members.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(members.getByText('Bruno')).toHaveCount(0);
  await close(members);
  const locked = page.locator('pl-locked-record');
  await page.locator('pl-entry-row').last().click();
  await expect(locked.getByRole('definition').getByText('Bruno')).toBeVisible();
  await take('locked-expense');
  await close(locked);
  await page.locator('pl-transfer-row').last().click();
  await take('locked-transfer');
  await close(locked);
  await page.getByRole('button', { name: 'Members and invitations' }).click();
  await members.getByRole('button', { name: 'Leave household' }).click();
  await members.getByRole('button', { name: 'Yes, close it' }).scrollIntoViewIfNeeded();
  await take('members-close');
  await close(members);

  example.brunoLeft = false;
  example.brunoIsOwner = true;
  await page.reload();
  await section.getByRole('button', { name: 'Household' }).click();
  await page.getByRole('button', { name: 'Members', exact: true }).click();
  await members.getByRole('button', { name: 'Leave household' }).click();
  await take('members-leave');
  await members.getByRole('button', { name: 'Yes, leave' }).click();
  await expect(members).toBeHidden();
  await expect(page.locator('pl-share-row')).toHaveCount(3);
  await take('home-after-leaving');

  await expect(page.locator('ion-toast')).toHaveCount(0, { timeout: 10_000 });
  // Never answered, so that the form keeps saving.
  await page.route('**/api/spaces/*/entries', (route) =>
    route.request().method() === 'POST' ? undefined : route.fallback(),
  );
  await open('Expense');
  await form.getByLabel('Amount', { exact: true }).fill('12.50');
  await form.getByRole('button', { name: 'Groceries' }).click();
  await form.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText('Discard this expense?')).toBeVisible();
  await take('form-discard');
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await form.getByRole('button', { name: 'Add €12.50' }).click();
  await form.getByRole('button', { name: 'Saving…' }).scrollIntoViewIfNeeded();
  await take('form-saving');

  await page.goto(INVITATION_LINK);
  await page.getByLabel('Your name').fill('Bruno');
  await take('invitation');
  expect(errors).toEqual([]);
  await page.goto(USED_LINK);
  await expect(page.getByText('This invitation was already used.')).toBeVisible();
  await take('invitation-used');
});

/** The page and every sheet whose content is wider than itself. */
function tooWide(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('html, .ion-content-scroll-host'))
      .filter((element) => element.scrollWidth > element.clientWidth)
      .map((element) => element.tagName.toLowerCase()),
  );
}
