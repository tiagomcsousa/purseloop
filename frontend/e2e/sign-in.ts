import { expect, Page } from '@playwright/test';

/** As a fake local user from the realm file. */
export async function signIn(page: Page): Promise<void> {
  await page.goto('/');
  await signInFromWelcome(page, 'ana');
  await expect(page.getByText('Personal', { exact: true })).toBeVisible();
}

export async function signInFromWelcome(page: Page, username: 'ana' | 'bruno'): Promise<void> {
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.locator('#username').fill(username);
  await page.locator('#password').fill('purseloop');
  await page.locator('#kc-login').click();
}

/** Collects what the browser reports as an error. */
export function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}
