import { defineConfig, devices } from '@playwright/test';

const port = 4176;

// `pnpm bench`: timings in Chromium, written to bench/results.md. Run
// `pnpm build` first, because the size table reads dist/.
export default defineConfig({
  testDir: 'bench',
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: `vite --port ${port} --strictPort`,
    url: `http://localhost:${port}/bench/harness.html`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
