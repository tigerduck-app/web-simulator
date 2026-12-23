// Renders every symbol the iOS simulator names with sf('name', 'weight', 'large'), and drops the unused ones.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = dirname(fileURLToPath(import.meta.url));
const source = dirname(folder);
const names = new Set(
  readdirSync(source, { recursive: true })
    .filter((name) => /\.tsx?$/.test(name))
    .flatMap((name) => [...readFileSync(join(source, name), 'utf8').matchAll(/\bsf\(\s*'([a-z0-9.]+)'(?:,\s*'([a-z]+)')?(?:,\s*'(large)')?\s*\)/g)])
    .map(([, name, weight = 'regular', scale]) => `${name}@${weight}${scale ? '+large' : ''}`)
);
for (const file of readdirSync(folder)) if (file.endsWith('.png') && !names.has(file.slice(0, -4))) rmSync(join(folder, file));
process.stdout.write(execFileSync('swift', [join(folder, 'render.swift'), folder, ...[...names].sort()]));
