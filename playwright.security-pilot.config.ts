import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './e2e/security-pilot', workers: 1, fullyParallel: false, retries: 0,
  timeout: 180000, expect: { timeout: 15000 },
  outputDir: 'output/playwright/security-pilot/results',
  reporter: [['list'], ['html', { outputFolder: 'output/playwright/security-pilot/report', open: 'never' }]],
  use: { ...devices['Desktop Chrome'], baseURL: 'https://panel.autotable.test', ignoreHTTPSErrors: true, actionTimeout: 15000, navigationTimeout: 20000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: process.env.SECURITY_PILOT_CONTAINERS === '1' ? 'node scripts/security-pilot-container-stack.mjs' : 'node scripts/security-pilot-stack.mjs', url: 'http://127.0.0.1:4186', timeout: process.env.SECURITY_PILOT_CONTAINERS === '1' ? 600000 : 300000, reuseExistingServer: false, gracefulShutdown: { signal: 'SIGTERM', timeout: 30000 } },
  projects: [{ name: 'chromium' }],
});
