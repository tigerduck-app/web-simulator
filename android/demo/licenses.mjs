#!/usr/bin/env node
// Writes licenses.json, what the app's page of open source licenses lists, as LicenseCatalog.kt puts it together: node android/demo/licenses.mjs <the app's checkout>
// The notices that some libraries carry besides are left out, for they are ten times as large as all else.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { reflow } from '../screens/settings/reflow.ts';

const repo = process.argv[2];
if (!repo) throw new Error('name the checkout of tigerduck-app-android');
const read = (path) => readFileSync(join(repo, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const [phone, watch, extras] = ['app/src/play/res/raw/aboutlibraries.json', 'app/src/play/res/raw/aboutlibraries_wear.json', 'app/src/main/res/raw/extra_licenses.json'].map(json);

/** Each text once, by its number. */
const texts = [];
const numberOf = (name, content) => {
  const text = [name, reflow(content)];
  const at = texts.findIndex(([, one]) => one === text[1]);
  return at < 0 ? texts.push(text) - 1 : at;
};
const unique = (all) => [...new Set(all.filter((one) => one?.trim()))];
const byTitle = (a, b) => (a.title.toLowerCase() < b.title.toLowerCase() ? -1 : a.title.toLowerCase() > b.title.toLowerCase() ? 1 : 0);

function entriesOf({ libraries, licenses }) {
  const groups = new Map();
  for (const library of libraries) {
    const key = [library.uniqueId.split(':')[0], ...library.licenses.toSorted()].join('|');
    groups.set(key, [...(groups.get(key) ?? []), library]);
  }
  return [...groups.values()].map((members) => {
    const all = members.toSorted((a, b) => (a.uniqueId < b.uniqueId ? -1 : 1));
    const own = all[0].licenses.map((id) => ({ id, ...licenses[id] }));
    return {
      title: all[0].uniqueId.split(':')[0], names: own.map(({ spdxId, name }) => spdxId ?? name),
      artifacts: all.map(({ uniqueId, artifactVersion }) => [uniqueId, artifactVersion].filter(Boolean).join(' ')),
      holders: unique([...all.map((one) => one.organization?.name), ...all.flatMap(({ developers = [] }) => developers.map(({ name }) => name)), ...all.flatMap(({ uniqueId }) => extras.holders[uniqueId] ?? [])]),
      website: all.find((one) => one.website?.trim())?.website ?? all.find((one) => one.scm?.url?.trim())?.scm.url,
      texts: own.filter(({ content }) => content?.trim()).map(({ name, content }) => numberOf(name, content)),
      links: own.filter(({ content }) => !content?.trim()).map(({ name, url }) => [name, url]),
    };
  });
}
const contentOf = ({ text, textAsset, licenseRef }) => text ?? (textAsset ? read(`name-abbr/LICENSE`) : Object.values(phone.licenses).find(({ spdxId, content }) => spdxId === licenseRef && content?.trim())?.content);
const added = extras.entries.map((entry) => ({
  title: entry.title, names: [entry.spdxId ?? entry.licenseName], artifacts: [], holders: entry.holders, website: entry.website, note: entry.note, isOwn: entry.firstParty, texts: [numberOf(entry.licenseName, contentOf(entry))], links: [],
}));

const catalog = { app: reflow(read('LICENSE')), phone: [...entriesOf(phone), ...added].sort(byTitle), watch: entriesOf(watch).sort(byTitle), texts };
writeFileSync(join(import.meta.dirname, 'licenses.json'), `${JSON.stringify(catalog)}\n`);
console.log(`${catalog.phone.length} and ${catalog.watch.length} entries, ${texts.length} texts`);
