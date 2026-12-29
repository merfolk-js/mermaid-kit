import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
// After the theme, so the kit's stylesheet comes after the theme's.
import { enhanceAppWithMermaidKit } from '@merfolk-js/vitepress-mermaid-kit/theme';

export default {
  extends: DefaultTheme,
  enhanceApp(ctx) {
    enhanceAppWithMermaidKit(ctx);
  },
} satisfies Theme;
