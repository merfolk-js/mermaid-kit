import css from '@eslint/css';
import tsParser from '@typescript-eslint/parser';
import baselineJs from 'eslint-plugin-baseline-js';

// The packages' browser support target: Baseline Widely available. See "Browser support" in
// CONTRIBUTING.md.
const BASELINE = 'widely';

// Only the Baseline checks run here, on what the packages send to readers' browsers. The lightbox
// has a lint of its own, and docs-site/ has its own target.
export default [
  { ignores: ['**/dist/', '**/node_modules/', '**/*.test.ts'] },
  { files: ['**/*.ts'], languageOptions: { parser: tsParser } },
  {
    files: ['packages/*/src/**/*.ts'],
    plugins: { 'baseline-js': baselineJs },
    rules: {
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
  {
    files: ['packages/*/src/**/*.css'],
    language: 'css/css',
    plugins: { css },
    rules: { 'css/use-baseline': ['error', { available: BASELINE }] },
  },
];
