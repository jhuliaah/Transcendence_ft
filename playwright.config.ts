import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',

  fullyParallel: false,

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
    command: 'NODE_ENV=test PROTOCOL_HEADER=x-forwarded-proto HOST=127.0.0.1 PORT=4173 node build',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    // Credenciais falsas: o e2e verifica o redirecionamento sem falar com o Google de verdade.
    env: {
      GOOGLE_CLIENT_ID: 'e2e-google-client-id',
      GOOGLE_CLIENT_SECRET: 'e2e-google-client-secret',
      GOOGLE_REDIRECT_URI: 'http://127.0.0.1:4173/login/google/callback'
    },
    timeout: 30_000,
    stdout: 'pipe'
  }
});
