import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: fileURLToPath(new URL('src/index.ts', import.meta.url)),
      // `iife` is for a plain <script> tag: it defines `window.MermaidLightbox`.
      formats: ['es', 'iife'],
      name: 'MermaidLightbox',
      fileName: (format) => (format === 'es' ? 'mermaid-lightbox.js' : 'mermaid-lightbox.iife.js'),
    },
  },
});
