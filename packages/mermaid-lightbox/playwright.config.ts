import { defineConfig, devices } from '@playwright/test';
import { MERMAID_MAJORS, type MermaidMajor } from './e2e/helpers';

const port = 4174;

const browsers = {
  chromium: devices['Desktop Chrome'],
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
};

export default defineConfig<{ mermaidMajor: MermaidMajor }>({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // CI's default is half the cores, and its runners have few to begin with.
  ...(process.env.CI ? { workers: '100%' } : {}),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://localhost:${port}`, trace: 'on-first-retry' },
  // The pages load the built library from dist/, so run `pnpm build` first.
  webServer: {
    command: 'node e2e/static-server.mjs',
    env: { PORT: String(port) },
    url: `http://localhost:${port}/e2e/pages/harness.html?mermaid=${MERMAID_MAJORS[0]}`,
    reuseExistingServer: !process.env.CI,
  },
  // Every test runs in each browser against each supported Mermaid major:
  // `chromium-mermaid-11`, `chromium-mermaid-12`, and so on.
  projects: Object.entries(browsers).flatMap(([browser, device]) =>
    MERMAID_MAJORS.map((mermaidMajor) => ({
      name: `${browser}-mermaid-${mermaidMajor}`,
      use: { ...device, mermaidMajor },
    })),
  ),
});
