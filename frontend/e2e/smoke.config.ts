import { defineConfig } from '@playwright/test';
import { app, browser } from './shared-config';
import { BACKEND } from './smoke-backend';

const gradle = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew';

export default defineConfig({
  ...browser,
  testMatch: 'smoke.e2e.ts',
  webServer: [
    app,
    {
      command: `${gradle} bootTestRun --args=--server.port=${new URL(BACKEND).port}`,
      cwd: '../../backend',
      url: `${BACKEND}/actuator/health`,
      timeout: 240_000,
    },
  ],
});
