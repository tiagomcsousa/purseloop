import { PlaywrightTestConfig } from '@playwright/test';

export const app = {
  command: 'npm start',
  cwd: '..',
  url: 'http://localhost:4200',
  // Keycloak only accepts port 4200, so an app that already runs there is used.
  reuseExistingServer: true,
  timeout: 120_000,
};

export const browser: PlaywrightTestConfig = {
  testDir: '.',
  outputDir: '../test-results',
  reporter: 'list',
  forbidOnly: !!process.env['CI'],
  use: {
    baseURL: 'http://localhost:4200',
    // The installed Chrome, so that nothing has to be downloaded.
    channel: 'chrome',
    locale: 'en-US',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
};
