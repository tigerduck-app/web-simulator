import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { board } from './fidelity/board/plugin.ts';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [react(), board()],
  server: { port: 5190, strictPort: true, watch: { ignored: ['**/.cache/**'] } },
  build: {
    target: 'es2022',
    sourcemap: false,
    // The board is a development page and is left out.
    rollupOptions: {
      input: { ios: at('./ios/index.html'), embed: at('./embed/index.ts') },
      // Hosts load the embed element by a name that stays.
      output: { entryFileNames: (chunk) => (chunk.name === 'embed' ? 'embed.js' : 'assets/[name]-[hash].js') },
    },
  },
});
