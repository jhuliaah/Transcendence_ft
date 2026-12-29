import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',

  fullyParallel: false,

  workers: 1,

  retries: 0,

  reporter: 'list',

  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    extraHTTPHeaders: {
      'x-forwarded-proto': 'http'
    }
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ],

  webServer: {
    command:
      'NODE_ENV=test PROTOCOL_HEADER=x-forwarded-proto HOST=127.0.0.1 PORT=4173 node server.js',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    env: {
      BODY_SIZE_LIMIT: '3M',
      GOOGLE_CLIENT_ID: 'e2e-google-client-id',
      GOOGLE_CLIENT_SECRET: 'e2e-google-client-secret',
      GOOGLE_REDIRECT_URI: 'http://127.0.0.1:4173/login/google/callback',
      CHAT_ALLOWED_ORIGINS: 'http://127.0.0.1:4173'
    },
    timeout: 30_000,
    stdout: 'pipe'
  }
});
