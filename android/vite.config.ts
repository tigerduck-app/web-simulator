import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Builds the Android simulator into the same `dist/` after the iOS one. In one build the two would share one style, for
 * `cssCodeSplit: false` makes a single file that every page loads, and one chunk of what both use.
 * `npm run dev` serves /android/ as it is, with the config at the root.
 */
export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  publicDir: false,
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    outDir: 'dist',
    emptyOutDir: false,
    cssCodeSplit: false,
    rollupOptions: { input: { android: fileURLToPath(new URL('./index.html', import.meta.url)) }, output: { assetFileNames: 'assets/android-[hash][extname]' } },
  },
});
