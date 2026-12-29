import { withMermaidKit } from '@merfolk-js/vitepress-mermaid-kit';
import { defineConfig } from 'vitepress';

export default withMermaidKit(
  defineConfig({
    title: 'VitePress fixture',
    outDir: 'dist',
    themeConfig: {
      sidebar: [
        { text: 'Flowchart', link: '/flowchart' },
        { text: 'Mustache', link: '/mustache' },
        { text: 'Mindmap', link: '/mindmap' },
        { text: 'ELK layout', link: '/elk' },
        { text: 'Written caption', link: '/written-caption' },
        { text: 'Code', link: '/code' },
      ],
    },
    // Mermaid's diagram chunks are over Vite's 500 kB warning.
    vite: { build: { chunkSizeWarningLimit: 5000 } },
  }),
);
