// Has iOS draw every symbol the iOS simulator names with sf('name', 'weight', 'large'), once for any size and once for
// each size it is drawn at, and drops the unused ones. sizes.json holds what render.swift tells of each. menu.json holds where a menu's symbols
// begin in the app's shots, in pixels from the left of their room and from its middle down; one it lacks is drawn as any other. used.json lists the
// sizes: what the shots of fidelity/shoot.mjs held is added to it. Needs an Xcode simulator that shoot.mjs made.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inSimulator } from '../../fidelity/reference/swift.mjs';

const folder = dirname(fileURLToPath(import.meta.url));
const source = dirname(folder);
const names = new Set(
  readdirSync(source, { recursive: true })
    .filter((name) => /\.tsx?$/.test(name))
    .flatMap((name) => [...readFileSync(join(source, name), 'utf8').matchAll(/\bsf\(\s*'([a-z0-9.]+)'(?:,\s*'([a-z]+)')?(?:,\s*'(large|small|layers|large\+layers)')?\s*\)/g)])
    .map(([, name, weight = 'regular', drawn]) => `${name}@${weight}${drawn ? `+${drawn}` : ''}`)
);
// What was new in the app comes with its symbols, all of one size.
const news = JSON.parse(readFileSync(join(source, '../demo/whats-new.json'), 'utf8'));
for (const { symbol } of news.flatMap(({ en }) => en.items)) if (symbol) names.add(`${symbol}@regular+layers~30`);
const shots = join(source, '../.cache/shots');
const shot = existsSync(shots) ? readdirSync(shots, { recursive: true }).filter((name) => name.endsWith('.json')) : [];
const seen = shot.flatMap((name) => readFileSync(join(shots, name), 'utf8').match(/(?<="kind":"symbol","label":")[^"]+/g) ?? []);
const list = join(folder, 'used.json');
const used = [...new Set([...JSON.parse(readFileSync(list, 'utf8')), ...seen])].filter((name) => names.has(name.split('~')[0]) && !name.includes('~menu')).sort();
writeFileSync(list, `${JSON.stringify(used, null, 2)}\n`);
for (const name of used) names.add(name);

const swift = inSimulator(join(folder, 'render.swift'));
const asked = join(swift.folder, 'names.json');
writeFileSync(asked, JSON.stringify([...names]));
const [english, chinese] = ['en', 'zh-Hant-TW'].map((language) => {
  const drawn = join(swift.folder, language);
  mkdirSync(drawn);
  return { drawn, sizes: JSON.parse(swift.run(language, drawn, join(folder, 'menu.json'), asked)) };
});
const sizes = {};
for (const name of Object.keys(english.sizes)) {
  const keep = ({ drawn, sizes: all }, as) => {
    copyFileSync(join(drawn, `${name}.png`), join(folder, `${as}.png`));
    sizes[as] = all[name];
  };
  keep(english, name);
  // A few symbols are letters, which Chinese has its own of.
  const [one, other] = [english, chinese].map(({ drawn }) => readFileSync(join(drawn, `${name}.png`)));
  if (!one.equals(other)) keep(chinese, `${name}.zh`);
}
for (const file of readdirSync(folder)) if (file.endsWith('.png') && !sizes[file.slice(0, -4)]) rmSync(join(folder, file));
writeFileSync(join(folder, 'sizes.json'), `{\n${Object.keys(sizes).sort().map((name) => `${JSON.stringify(name)}: ${JSON.stringify(sizes[name])}`).join(',\n')}\n}\n`);
console.log(`rendered ${Object.keys(sizes).length} symbols`);
