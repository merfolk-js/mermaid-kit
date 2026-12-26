/** @type {import("prettier").Config} */
export default {
  printWidth: 100,
  proseWrap: 'preserve',
  singleQuote: true,
  tabWidth: 2,
  useTabs: false,
  overrides: [
    {
      files: ['*.md', '**/*.md'],
      options: {
        singleQuote: false,
      },
    },
  ],
};
