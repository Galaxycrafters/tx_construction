// Checks every data file against its schema, and that the ids they use for each other exist.
//   node tools/validate-data.mjs
import Ajv2020 from 'ajv/dist/2020.js';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadDataset } from '../public/js/core/dataset.js';
import { DATA, readData } from './lib.mjs';
import { committed, sameGrid } from './revisions.mjs';

const SCHEMAS = new URL('../schema/', import.meta.url);

/** Resolves to a list of problems. An empty list means the data is good. */
export async function validateData(read = readData) {
  const ajv = new Ajv2020({ allErrors: true, strictTypes: false }), problems = [];
  for (const file of (await readdir(SCHEMAS)).filter((f) => f.endsWith('.json'))) ajv.addSchema(JSON.parse(await readFile(new URL(file, SCHEMAS), 'utf8')));

  const check = async (path, schema) => {
    let data;
    try { data = await read(path); } catch (e) { problems.push(`${path}: ${e.message}`); return null; }
    const ok = ajv.getSchema(`${schema}.schema.json`);
    if (!ok(data)) for (const e of ok.errors.slice(0, 10)) problems.push(`${path}${e.instancePath}: ${e.message}`);
    return data;
  };
  const manifest = await check('manifest.json', 'manifest');
  for (const name of ['catalog', 'flights', 'site.geo', 'site.overrides']) await check(`${name}.json`, name);
  for (const id of manifest?.structures ?? []) {
    const def = await check(`structures/${id}.json`, 'structure'), log = await check(`progress/${id}.json`, 'progress');
    if (def && def.id !== id) problems.push(`structures/${id}.json: its id is "${def.id}"`);
    if (log && log.structure !== id) problems.push(`progress/${id}.json: it belongs to "${log.structure}"`);
  }
  if (problems.length) return problems;

  // the loader refuses anything that points to an id that does not exist
  try {
    const data = await loadDataset(read), dates = data.flights.list.map((f) => f.id);
    if (dates.join() !== [...dates].sort().join()) problems.push('flights.json: the flights are not in order of date');
    if (new Set(dates).size !== dates.length) problems.push('flights.json: two flights have the same id');
    for (const f of data.flights.list) if (!f.id.startsWith(f.date)) problems.push(`flights.json: flight "${f.id}" has the date ${f.date}`);
    const { layers } = await read('site.geo.json'), overrides = await read('site.overrides.json'), ids = (list) => new Set(list.map((x) => x.id));
    const mapped = ids(layers.buildings), shown = ids(data.site.layers.buildings), lots = ids(layers.parking);
    for (const [id, b] of Object.entries(overrides.buildings)) if (!mapped.has(id) && !(b.outline && b.height)) problems.push(`site.overrides.json: there is no building "${id}" on the map. To add one, give it a height and an outline`);
    for (const id of Object.keys(overrides.roofUnits)) if (!shown.has(id)) problems.push(`site.overrides.json: there is no building "${id}" to put roof units on`);
    for (const id of Object.keys(overrides.parking)) if (!lots.has(id)) problems.push(`site.overrides.json: there is no car park "${id}" on the map`);
    for (const [name, list] of Object.entries(layers)) if (name !== 'trees' && ids(list).size !== list.length) problems.push(`site.geo.json: two features in "${name}" have the same id`);
    for (const s of data.structures) for (const z of s.zones) {
      if (z.levels.some((h, i) => i && h <= z.levels[i - 1])) problems.push(`structures/${s.id}.json: the heights of zone "${z.id}" do not go up`);
      const known = z.omit?.filter((id) => s.bayIndex.has(id)) ?? [];
      if (known.length || (z.omit && z.cols * z.rows - s.bays.filter((b) => b.zone === z).length !== z.omit.length)) problems.push(`structures/${s.id}.json: "omit" names a bay that is not in zone "${z.id}"`);
    }
  } catch (e) { problems.push(e.message); }
  return problems;
}

/**
 * A log belongs to the bays of one modelRev. Changing the bays without raising it would quietly give every bay the
 * history of another one, so this compares each structure with the first committed file of the same revision.
 */
export async function validateRevisions(read = readData) {
  const problems = [];
  for (const id of (await read('manifest.json')).structures) {
    const def = await read(`structures/${id}.json`), first = committed(id, def.modelRev).at(-1);
    if (first && !sameGrid(first, def)) problems.push(`structures/${id}.json: the bays have changed, but modelRev is still ${def.modelRev}. Raise it, then run node tools/remap-bays.mjs ${id}`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = [...await validateData()];
  if (!problems.length || problems.every((p) => p.includes('Remap the log'))) problems.push(...await validateRevisions());
  for (const p of problems) console.error(p);
  if (problems.length) process.exit(1);
  console.log(`The data in ${DATA} is valid`);
  const { refreshed } = await readData('flights.json'), age = Math.floor((Date.now() - Date.parse(refreshed)) / 864e5);
  if (age > 30) console.log(`Titles and links of the videos were last refreshed ${age} days ago. YouTube asks for every 30 days: run npm run flights`);
}
