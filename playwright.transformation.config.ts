import { defineConfig } from '@playwright/test';
import base from './playwright.config';
export default defineConfig({ ...base, testMatch: ['smoke.spec.ts', 'transformation.spec.ts'], webServer: { ...base.webServer as object, command: 'node scripts/e2e-stack.mjs', url: 'http://127.0.0.1:4173', reuseExistingServer: true } });
