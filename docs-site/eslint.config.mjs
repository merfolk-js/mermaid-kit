import css from '@eslint/css';
import tsParser from '@typescript-eslint/parser';
import astro from 'eslint-plugin-astro';
import baselineJs from 'eslint-plugin-baseline-js';

// The docs site's browser support target: Baseline 2025. See "Browser support" in
// CONTRIBUTING.md, and keep it in step with `browserslist` in package.json.
const BASELINE = 2025;

// Only the Baseline checks run here; Prettier owns formatting, and there is no other lint.
export default [
  { ignores: ['dist/', '.astro/', 'node_modules/'] },
  // Parses .astro files, and hands each <script> to the TypeScript parser as a file of its own
  // (`Component.astro/1_1.ts`), so the rule below can tell browser code from the frontmatter.
  ...astro.configs['flat/base'],
  { files: ['**/*.ts'], languageOptions: { parser: tsParser } },
  // JavaScript features outside the target, in the code that runs in readers' browsers: the
  // components' <script> blocks and src/scripts/. The frontmatter and src/*.ts run at build time, in
  // Node.
  {
    files: ['src/**/*.astro/*.{js,ts}', 'src/scripts/**/*.ts'],
    plugins: { 'baseline-js': baselineJs },
    rules: {
      // The same options as the plugin's `recommended` preset, which only covers .js files.
      'baseline-js/use-baseline': [
        'error',
        {
          available: BASELINE,
          includeWebApis: { preset: 'auto' },
          includeJsBuiltins: { preset: 'auto' },
        },
      ],
    },
  },
  // CSS features outside the target, in stylesheets. <style> blocks in .astro files aren't
  // checked: @eslint/css only reads .css files.
  {
    files: ['**/*.css'],
    language: 'css/css',
    plugins: { css },
    rules: {
      'css/use-baseline': ['error', { available: BASELINE }],
    },
  },
];
