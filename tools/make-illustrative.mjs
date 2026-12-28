// Writes the illustrative flights and progress logs by replaying the design's made-up schedule.
//   node tools/make-illustrative.mjs           write the files
//   node tools/make-illustrative.mjs --check   only check that the files match
// A log that holds real data, or that follows a newer model revision, is left alone.
import { readFile, writeFile } from 'node:fs/promises';
import { buildCatalog } from '../public/js/model/catalog.js';
import { bayName } from '../public/js/model/structure.js';
import { loadReference } from './reference/load.mjs';
import { DATA, formatLog, readData } from './lib.mjs';

const T = loadReference(), catalog = buildCatalog(await readData('catalog.json')), check = process.argv.includes('--check');
const flightId = (k) => new Date(Date.UTC(2026, 3, 1) + k * 7 * 864e5).toISOString().slice(0, 10);
const flightIds = Array.from({ length: T.LAST + 1 }, (_, k) => flightId(k));

// a bay in the design's terms, as [element, part, stage number] in the catalog's terms
const partsOf = (s, c) => (s.kind === 'ground' ? [['ground', null, c.g]] : [
  ['ground', null, c.g], ['foundation', null, c.f], ['frame', null, c.fr],
  ...Array.from({ length: s.levels }, (_, i) => ['floors', String(i + 1), c.fl > i ? 1 : 0]),
  ['roof', null, c.rf], ['walls', 'row-', c.wc], ['walls', 'col+', c.wb], ['walls', 'row+', c.wd], ['walls', 'col-', c.wa]
]);

function logOf(s) {
  const flights = [];
  for (let k = 0; k <= T.LAST; k++) {
    const updates = new Map();
    for (let j = 0; j < s.ny; j++) for (let i = 0; i < s.nx; i++) {
      const was = k ? partsOf(s, T.cell(s, i, j, k - 1)) : null;
      partsOf(s, T.cell(s, i, j, k)).forEach(([element, part, value], n) => {
        if (value === (was ? was[n][2] : 0)) return;
        const stage = catalog.element(element).stages[value - 1].id, key = [n, value].join();
        if (!updates.has(key)) updates.set(key, { n, value, update: { element, ...(part && { part }), stage, bays: [] } });
        updates.get(key).update.bays.push(bayName(i, j));
      });
    }
    if (updates.size) flights.push({ flight: flightIds[k], updates: [...updates.values()].sort((a, b) => a.n - b.n || a.value - b.value).map((u) => u.update) });
  }
  return { structure: s.id, modelRev: 1, basis: 'illustrative', flights };
}

const files = new Map(T.structs.map((s) => [`progress/${s.id}.json`, formatLog(logOf(s))]));
files.set('flights.json', `{
  "basis": "illustrative",
  "credit": "Joe Tegtmeyer",
  "channel": "https://www.youtube.com/@JoeTegtmeyer",
  "flights": [
${flightIds.map((id) => `    { "id": "${id}", "date": "${id}" }`).join(',\n')}
  ]
}
`);

let stale = 0;
for (const [path, text] of files) {
  const now = await readFile(DATA + path, 'utf8').catch(() => null);
  if (now === text) continue;
  const old = now && JSON.parse(now);
  if (old && (old.basis !== 'illustrative' || (old.modelRev ?? 1) !== 1)) { console.log(`${path}: real data or a newer model, left alone`); continue; }
  if (check) { stale++; console.error(`${path} does not match the illustrative schedule`); } else { await writeFile(DATA + path, text); console.log(`${path} written`); }
}
if (stale) process.exit(1);
console.log(check ? 'The illustrative data is up to date' : 'Done');
