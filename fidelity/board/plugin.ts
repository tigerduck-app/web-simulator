import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, normalize } from 'node:path';
import type { Plugin } from 'vite';

const ROOT = process.cwd();
const CACHE = join(ROOT, '.cache');
const VARIANTS = ['zh-light', 'zh-dark', 'en-light', 'en-dark'];

const json = (path: string) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null; // not written yet, or being written
  }
};
const stamp = (path: string) => (existsSync(path) ? statSync(path).mtimeMs : 0);

function state() {
  const version = existsSync(join(CACHE, 'reference/version')) ? readFileSync(join(CACHE, 'reference/version'), 'utf8').trim() : '';
  const dir = join(ROOT, 'fidelity/screens');
  const features = readdirSync(dir).filter((name) => name.endsWith('.json')).sort().map((name) => {
    const file = json(join(dir, name)) ?? { title: name, screens: {} };
    const screens = Object.entries(file.screens as Record<string, { title: string }>).map(([id, screen]) => ({
      id,
      title: screen.title,
      variants: Object.fromEntries(VARIANTS.map((variant) => [variant, {
        reference: stamp(join(CACHE, 'reference', version, variant, `${id}.png`)),
        shot: stamp(join(CACHE, 'shots', variant, `${id}.png`)),
        result: json(join(CACHE, 'results', variant, `${id}.json`)),
      }])),
    }));
    return { id: name.replace(/\.json$/, ''), title: file.title, order: file.order ?? 99, screens };
  }).sort((a, b) => a.order - b.order);
  return { version, now: json(join(CACHE, 'now.json')), features };
}

/** Serves the progress board at the dev server's root, with the pictures and results in `.cache/`. */
export function board(): Plugin {
  return {
    name: 'fidelity-board',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        if (url.pathname === '/') {
          response.writeHead(302, { location: '/fidelity/board/' });
          response.end();
        } else if (url.pathname === '/__board/state') {
          response.setHeader('content-type', 'application/json');
          response.end(JSON.stringify(state()));
        } else if (url.pathname.startsWith('/__board/')) {
          const path = normalize(join(CACHE, decodeURIComponent(url.pathname.slice('/__board/'.length))));
          if (!path.startsWith(CACHE) || !path.endsWith('.png') || !existsSync(path)) {
            response.writeHead(404);
            response.end();
            return;
          }
          response.setHeader('content-type', 'image/png');
          response.setHeader('cache-control', 'max-age=31536000');
          createReadStream(path).pipe(response);
        } else next();
      });
    },
  };
}
