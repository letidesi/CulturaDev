import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  workers: 1,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4310',
    browserName: 'chromium',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node fixtures/api.mjs',
      url: 'http://127.0.0.1:4311/api/health',
      timeout: 30_000,
    },
    {
      command: 'pnpm exec next dev --hostname 127.0.0.1 --port 4310',
      url: 'http://127.0.0.1:4310',
      env: {
        CULTURADEV_E2E: 'playwright',
        CULTURADEV_API_ORIGIN: 'http://127.0.0.1:4311',
        NEXT_TELEMETRY_DISABLED: '1',
      },
      timeout: 120_000,
    },
  ],
});
