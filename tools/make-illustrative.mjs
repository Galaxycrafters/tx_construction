// Writes the illustrative progress logs: the design's made-up schedule, spread over the flights in flights.json.
//   node tools/make-illustrative.mjs           write the files
//   node tools/make-illustrative.mjs --check   only check that the files match
// A log that holds real data, or that follows a newer model revision, is left alone.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildCatalog } from '../public/js/model/catalog.js';
import { buildStructure } from '../public/js/model/structure.js';
import { loadReference } from './reference/load.mjs';
import { DATA, formatLog, readData } from './lib.mjs';
import { makeLog } from './progress-log.mjs';

const T = loadReference(), START = Date.UTC(2026, 3, 1), WEEK = 7 * 864e5;
/** The schedule counts in weeks since 1 April 2026. It is a formula, so it can also be asked about days in between. */
const weekOf = (date) => (Date.parse(date + 'T00:00:00Z') - START) / WEEK;

/** The flights of the design: 38, one every week. The tests use them. */
export const designFlights = Array.from({ length: T.LAST + 1 }, (_, k) => { const date = new Date(START + k * WEEK).toISOString().slice(0, 10); return { id: date, date }; });

// the stage number of one part of a bay, from the design's own terms for it
const valueIn = (c, { element, floor, part }) => ({
  ground: c.g, foundation: c.f, frame: c.fr, floors: c.fl >= floor ? 1 : 0, roof: c.rf, walls: { 'row-': c.wc, 'col+': c.wb, 'row+': c.wd, 'col-': c.wa }[part]
})[element.id];

/** The made-up log of a structure over these flights, or null for one that the design does not have. */
export function illustrate(def, catalog, flights) {
  const s = T.struct(def.id), structure = buildStructure({ ...def, modelRev: 1 }, catalog);
  return s && makeLog(structure, { basis: 'illustrative', flightIds: flights.map((f) => f.id), at: (p, bay, k) => valueIn(T.cell(s, bay.col, bay.row, weekOf(flights[k].date)), structure.parts[p]) });
}

/** Brings the illustrative logs in line with flights.json. Resolves to what it did, a line for each file. */
export async function updateIllustrative({ check = false } = {}) {
  const catalog = buildCatalog(await readData('catalog.json')), { flights } = await readData('flights.json'), { structures } = await readData('manifest.json'), out = [];
  for (const id of structures) {
    const path = `progress/${id}.json`, now = await readFile(DATA + path, 'utf8').catch(() => null), old = now && JSON.parse(now);
    if (old && (old.basis !== 'illustrative' || old.modelRev !== 1)) { out.push(`${path}: real data or a newer model, left alone`); continue; }
    const log = illustrate(await readData(`structures/${id}.json`), catalog, flights), text = log && formatLog(log);
    if (!log || text === now) continue;
    if (!check) await writeFile(DATA + path, text);
    out.push(`${path} ${check ? 'does not match the illustrative schedule' : 'written'}`);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check'), lines = await updateIllustrative({ check });
  lines.forEach((l) => console.log(l));
  if (check && lines.some((l) => l.includes('does not match'))) process.exit(1);
  console.log(check ? 'The illustrative data is up to date' : 'Done');
}
