import { defineConfig } from '@playwright/test';

const url = 'http://localhost:4173';

export default defineConfig({
  testDir: 'apps/web/e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: url },
  webServer: { command: 'pnpm build && pnpm --filter @fmrl/web exec vite preview --port 4173 --strictPort', url },
});
