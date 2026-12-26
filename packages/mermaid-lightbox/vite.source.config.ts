import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The `/source` entry. It is a build of its own because an `iife` build takes one entry.
export default defineConfig({
  build: {
    // Runs after the main build, whose files are already in dist/.
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(new URL('src/source.ts', import.meta.url)),
      // `iife` is for a plain <script> tag: it defines `window.MermaidLightboxSource`.
      formats: ['es', 'iife'],
      name: 'MermaidLightboxSource',
      fileName: (format) => (format === 'es' ? 'source.js' : 'source.iife.js'),
    },
  },
});
