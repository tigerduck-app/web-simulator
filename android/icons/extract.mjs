#!/usr/bin/env node
// Writes the paths of the Material icons the screens name to paths.json, read out of the very library the app draws them from:
// node android/icons/extract.mjs. The app must have been built once, which leaves the library in Gradle's cache.
import { execFileSync } from 'node:child_process';
import { globSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ANDROID = join(import.meta.dirname, '..');
const jars = globSync(join(homedir(), '.gradle/caches/*/transforms/*/transformed/material-icons-{core,extended}-release/jars/classes.jar'));
const code = readdirSync(ANDROID, { recursive: true }).filter((name) => /\.tsx?$/.test(name)).map((name) => readFileSync(join(ANDROID, name), 'utf8')).join('\n');
const names = [...new Set([...code.matchAll(/\bicon\(\s*'(\w+(?:\/\w+)*)'/g)].map(([, name]) => name))].sort();

const COMMANDS = {
  moveTo: 'M', moveToRelative: 'm', lineTo: 'L', lineToRelative: 'l', horizontalLineTo: 'H', horizontalLineToRelative: 'h', verticalLineTo: 'V',
  verticalLineToRelative: 'v', curveTo: 'C', curveToRelative: 'c', reflectiveCurveTo: 'S', reflectiveCurveToRelative: 's', quadTo: 'Q',
  quadToRelative: 'q', reflectiveQuadTo: 'T', reflectiveQuadToRelative: 't', arcTo: 'A', arcToRelative: 'a', close: 'Z',
};

/** Follows the constants a method pushes and writes down the path it builds from them. */
function pathOf(name) {
  const type = `androidx.compose.material.icons.${name.includes('/') ? name.split('/').slice(0, -1).join('.') : 'filled'}.${name.split('/').at(-1)}Kt`;
  const listing = execFileSync('javap', ['-c', '-p', '-cp', jars.join(':'), type], { encoding: 'utf8' });
  const stack = [];
  let path = '';
  for (const line of listing.split('\n')) {
    const constant = line.match(/ldc\s.*\/\/ float (\S+)f$/)?.[1] ?? line.match(/\b[fi]const_(\d)\b/)?.[1] ?? (/iconst_m1/.test(line) ? '-1' : undefined);
    if (constant !== undefined) stack.push(Number(constant));
    const [, method, args] = line.match(/PathBuilder\.(\w+):\(([FZ]*)\)/) ?? [];
    if (!COMMANDS[method]) continue;
    const values = args.length ? stack.splice(-args.length) : [];
    if (values.length < args.length) throw new Error(`${name}: a value of ${method} is not a constant`);
    path += COMMANDS[method] + values.join(' ');
  }
  if (!path) throw new Error(`${name} has no path`);
  return path;
}

writeFileSync(join(import.meta.dirname, 'paths.json'), `${JSON.stringify(Object.fromEntries(names.map((name) => [name, pathOf(name)])), null, 1)}\n`);
console.log(`${names.length} icons`);
