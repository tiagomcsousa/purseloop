import { defineConfig, devices } from '@playwright/test';
import { app, browser } from './shared-config';

const { viewport, isMobile, hasTouch } = devices['iPhone 14'];
const phone = { viewport: { ...viewport, height: 844 }, isMobile, hasTouch };
const desktop = { viewport: { width: 1280, height: 800 } };

export default defineConfig({
  ...browser,
  testMatch: 'screenshots.e2e.ts',
  webServer: app,
  projects: [
    { name: 'phone-light', use: { ...phone, colorScheme: 'light' } },
    { name: 'phone-dark', use: { ...phone, colorScheme: 'dark' } },
    { name: 'desktop-light', use: { ...desktop, colorScheme: 'light' } },
    { name: 'desktop-dark', use: { ...desktop, colorScheme: 'dark' } },
  ],
});
