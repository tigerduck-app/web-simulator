import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const TARGETS = ['tap', 'hold', 'press', 'swipe', 'scrollTo', 'into', 'waitFor'];

const SCREENS = join(import.meta.dirname, '../screens');
const DEMO = JSON.parse(readFileSync(join(import.meta.dirname, '../../demo/demo.json'), 'utf8'));

const read = (folder) => Object.assign({}, ...readdirSync(folder).filter((name) => name.endsWith('.json')).sort()
  .map((name) => JSON.parse(readFileSync(join(folder, name), 'utf8')).screens));

/** Every screen of a folder's files by id, with the steps of those it comes from in front of its own, and as `chain` itself and those. Another folder's may come from `screens/`. */
export function readScreens(folder) {
  const own = read(folder);
  const screens = { ...read(SCREENS), ...own };
  const steps = (id, after = []) => {
    if (after.includes(id)) throw new Error(`from goes round in a circle: ${[...after, id].join(' > ')}`);
    if (!screens[id]) throw new Error(`no screen ${id}${after.length ? `, which ${after.at(-1)} comes from` : ''}`);
    const { from, steps: own = [] } = screens[id];
    return [...[from ?? []].flat().flatMap((one) => steps(one, [...after, id])), ...own];
  };
  const chain = (id) => [id, ...[screens[id].from ?? []].flat().flatMap(chain)];
  return Object.fromEntries(Object.keys(own).map((id) => [id, { ...screens[id], steps: steps(id), chain: chain(id) }]));
}

/** The ids that the names stand for: all of them for no names, and for `x*` those that start with x. */
export function pick(ids, names) {
  if (!names.length) return ids;
  const picked = new Set(names.flatMap((name) => {
    const found = name.endsWith('*') ? ids.filter((id) => id.startsWith(name.slice(0, -1))) : ids.filter((id) => id === name);
    if (!found.length) throw new Error(`no screen ${name}`);
    return found;
  }));
  return ids.filter((id) => picked.has(id));
}

/** The order in which one walk leads to the most screens: each comes after the one it goes on from, and what only opens
 * something before what scrolls or types there, for the driver can close it again and go on. */
export function inOrder(screens, ids) {
  const opens = (step) => ['tap', 'hold', 'press', 'waitFor', 'wait'].some((name) => step[name]);
  const way = (id) => screens[id].steps.map((step) => Number(!opens(step)) + JSON.stringify(step)).join('\n');
  // What a `last` screen does to the keychain stays until the simulator starts again.
  const late = (id) => Number(screens[id].last ?? false);
  return ids.toSorted((a, b) => late(a) - late(b) || (way(a) < way(b) ? -1 : 1));
}

/** A step as the test runner decodes it: targets as objects, labels in one language. */
export function plainStep(step, language) {
  const target = (value) => {
    if (typeof value === 'string') return { key: value };
    const { demo, ...rest } = value;
    const label = demo ? demo.split('.').reduce((at, name) => at?.[name], DEMO) : value.label;
    if (demo && !label) throw new Error(`demo.json has no ${demo}`);
    return typeof label === 'object' ? { ...rest, label: label[language] } : demo ? { ...rest, label } : rest;
  };
  return {
    ...step,
    ...Object.fromEntries(TARGETS.filter((name) => step[name]).map((name) => [name, target(step[name])])),
    source: JSON.stringify(step),
  };
}
