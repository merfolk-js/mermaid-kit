import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The `/zoom` entry. It is a build of its own because an `iife` build takes one entry.
export default defineConfig({
  build: {
    // Runs after the main build, whose files are already in dist/.
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(new URL('src/zoom.ts', import.meta.url)),
      // `iife` is for a plain <script> tag: it defines `window.MermaidLightboxZoom`.
      formats: ['es', 'iife'],
      name: 'MermaidLightboxZoom',
      fileName: (format) => (format === 'es' ? 'zoom.js' : 'zoom.iife.js'),
    },
  },
});
