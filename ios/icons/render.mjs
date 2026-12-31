// Renders every symbol the iOS simulator names with sf('name', 'weight', 'large'), once for any size and once for
// each size it is drawn at, and drops the unused ones. menu.json holds where a menu's symbols begin in the app's shots,
// in pixels from the left of their room and from its middle down; one it lacks is drawn as any other. used.json lists the sizes: what the shots of
// fidelity/shoot.mjs held is added to it. phases.json holds how far the middle of a symbol of one size lies from its picture's in the app's shots,
// in pixels to the right and down.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = dirname(fileURLToPath(import.meta.url));
const source = dirname(folder);
const names = new Set(
  readdirSync(source, { recursive: true })
    .filter((name) => /\.tsx?$/.test(name))
    .flatMap((name) => [...readFileSync(join(source, name), 'utf8').matchAll(/\bsf\(\s*'([a-z0-9.]+)'(?:,\s*'([a-z]+)')?(?:,\s*'(large|small|layers|large\+layers)')?\s*\)/g)])
    .map(([, name, weight = 'regular', drawn]) => `${name}@${weight}${drawn ? `+${drawn}` : ''}`)
);
// What is new in the app comes with its symbols.
const about = JSON.parse(readFileSync(join(source, '../demo/about.json'), 'utf8'));
for (const { symbol } of about.whatsNew.en.items) if (symbol) names.add(`${symbol}@regular+layers`);
const shots = join(source, '../.cache/shots');
const shot = existsSync(shots) ? readdirSync(shots, { recursive: true }).filter((name) => name.endsWith('.json')) : [];
const seen = shot.flatMap((name) => readFileSync(join(shots, name), 'utf8').match(/(?<="kind":"symbol","label":")[^"]+/g) ?? []);
const list = join(folder, 'used.json');
const used = [...new Set([...JSON.parse(readFileSync(list, 'utf8')), ...seen])].filter((name) => names.has(name.split('~')[0]) && !name.includes('~menu')).sort();
writeFileSync(list, `${JSON.stringify(used, null, 2)}\n`);
for (const name of used) names.add(name);
const kept = new Set([...names, ...Object.keys(JSON.parse(readFileSync(join(folder, 'menu.json'), 'utf8'))).map((name) => `${name}~menu`)]);
for (const file of readdirSync(folder)) if (file.endsWith('.png') && !kept.has(file.slice(0, -4).replace(/\.zh$/, ''))) rmSync(join(folder, file));
process.stdout.write(execFileSync('swift', [join(folder, 'render.swift'), folder, ...[...names].sort()]));
