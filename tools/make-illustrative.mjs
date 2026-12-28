// Writes the illustrative flights and progress logs by replaying the design's made-up schedule.
//   node tools/make-illustrative.mjs           write the files
//   node tools/make-illustrative.mjs --check   only check that the files match
// A log that holds real data, or that follows a newer model revision, is left alone.
import { readFile, writeFile } from 'node:fs/promises';
import { buildCatalog } from '../public/js/model/catalog.js';
import { buildStructure } from '../public/js/model/structure.js';
import { loadReference } from './reference/load.mjs';
import { DATA, formatLog, readData } from './lib.mjs';
import { makeLog } from './progress-log.mjs';

const T = loadReference(), catalog = buildCatalog(await readData('catalog.json')), check = process.argv.includes('--check');
const flightId = (k) => new Date(Date.UTC(2026, 3, 1) + k * 7 * 864e5).toISOString().slice(0, 10);
const flightIds = Array.from({ length: T.LAST + 1 }, (_, k) => flightId(k));

// the stage number of one part of a bay, from the design's own terms for it
const valueIn = (c, { element, floor, part }) => ({
  ground: c.g, foundation: c.f, frame: c.fr, floors: c.fl >= floor ? 1 : 0, roof: c.rf, walls: { 'row-': c.wc, 'col+': c.wb, 'row+': c.wd, 'col-': c.wa }[part]
})[element.id];

async function logOf(s) {
  const structure = buildStructure({ ...await readData(`structures/${s.id}.json`), modelRev: 1 }, catalog);
  return makeLog(structure, { basis: 'illustrative', flightIds, at: (p, bay, k) => valueIn(T.cell(s, bay.col, bay.row, k), structure.parts[p]) });
}

const files = new Map(await Promise.all(T.structs.map(async (s) => [`progress/${s.id}.json`, formatLog(await logOf(s))])));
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
