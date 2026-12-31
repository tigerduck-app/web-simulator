import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { board } from './fidelity/board/plugin.ts';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Writes the licences of what others wrote and the build carries: they ask for that, and the build drops their comments. */
const licences = (): Plugin => ({
  name: 'licences',
  apply: 'build',
  generateBundle() {
    // A style's own imports are not among the modules.
    const folders = new Set(['ios/glass/', 'android/icons/', 'node_modules/@fontsource-variable/roboto/', 'node_modules/@fontsource-variable/inter/']);
    for (const id of this.getModuleIds()) for (const [folder] of [...id.matchAll(/node_modules\/(?:@[^/]+\/)?[^/]+\//g)].slice(-1)) folders.add(folder);
    const texts = [...folders].sort().filter((folder) => existsSync(at(folder))).map((folder) => {
      const file = readdirSync(at(folder)).find((name) => /^licen[cs]e/i.test(name));
      const named = () => {
        const { license, author } = JSON.parse(readFileSync(at(`${folder}package.json`), 'utf8'));
        return `${license} License\n\nCopyright (c) ${author?.name ?? author ?? 'its authors'}`;
      };
      return `${folder.replace('node_modules/', '').slice(0, -1)}\n\n${file ? readFileSync(at(folder + file), 'utf8').trim() : named()}\n`;
    });
    this.emitFile({ type: 'asset', fileName: 'licences.txt', source: texts.join(`\n${'-'.repeat(80)}\n\n`) });
  },
});

/** The screens that `<tigerduck-simulator>` has a picture of. */
const pictures = (platform: string) => readdirSync(at(`public/${platform}/posters/zh-light`)).map((file) => file.replace('.webp', ''));

export default defineConfig({
  define: { __PICTURES__: { ios: pictures('ios'), android: pictures('android') } },
  plugins: [react(), board(), licences()],
  server: { port: 5190, strictPort: true, watch: { ignored: ['**/.cache/**', '**/.claude/**'] } },
  build: {
    target: 'es2022',
    sourcemap: false,
    // One style of 30 KB comes with the first page. Of several, one that fails or is late would leave its page without.
    cssCodeSplit: false,
    // The board is a development page and is left out.
    rollupOptions: {
      input: { ios: at('./ios/index.html'), embed: at('./embed/index.ts') },
      // Hosts load the embed element by a name that stays.
      output: {
        entryFileNames: (chunk) => (chunk.name === 'embed' ? 'embed.js' : 'assets/[name]-[hash].js'),
        // Cloudflare answers a name with an @ by sending the browser to the same one with %40: each icon would be asked for twice.
        assetFileNames: ({ names }) => `assets/${(names[0] ?? 'asset').replace(/\.[^.]*$/, '').replace(/[^\w.-]/g, '_')}-[hash][extname]`,
      },
    },
  },
});
