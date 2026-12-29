import { defineConfig } from 'vitest/config';
import { resolveAssets } from '@merfolk-js/mermaid-kit/setup';
import { assetsModule } from './src/assets-module.js';

export default defineConfig({
  // The virtual modules the theme entry imports.
  plugins: [assetsModule(resolveAssets())],
  test: {
    include: ['src/**/*.test.ts'],
    // Every test, on each VitePress the package supports: `vitepress` is VitePress 1 here.
    projects: [
      { extends: true, test: { name: 'vitepress-1' } },
      {
        extends: true,
        resolve: { alias: { vitepress: 'vitepress-2' } },
        test: { name: 'vitepress-2' },
      },
    ],
  },
});
