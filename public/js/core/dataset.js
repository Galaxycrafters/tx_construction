// Loads every data file and links them together. Pages, statistics and the view all work on the result.
import { buildCatalog } from '../model/catalog.js';
import { buildSite } from '../model/site.js';
import { buildStructure } from '../model/structure.js';
import { buildFlights } from './flights.js';
import { buildProgress } from './progress.js';

/** `read` gets a path inside data/ and resolves to the parsed file, so this runs in a page and in Node. */
export async function loadDataset(read) {
  const manifest = await read('manifest.json');
  const each = (folder) => Promise.all(manifest.structures.map((id) => read(`${folder}/${id}.json`)));
  const [rawCatalog, rawFlights, geo, overrides, defs, logs] = await Promise.all([
    read('catalog.json'), read('flights.json'), read('site.geo.json'), read('site.overrides.json'), each('structures'), each('progress')
  ]);
  const catalog = buildCatalog(rawCatalog), flights = buildFlights(rawFlights);
  const structures = defs.map((def, i) => {
    const s = buildStructure(def, catalog);
    s.progress = buildProgress(s, logs[i], flights);
    return s;
  });
  const byId = new Map(structures.map((s) => [s.id, s]));
  return {
    catalog, flights, structures, site: buildSite(geo, overrides),
    structure: (id) => byId.get(id) || null,
    /** True while any progress on the site is made up. */
    illustrative: structures.some((s) => s.progress.madeUp),
    /** True as soon as some of it is not. */
    observed: structures.some((s) => !s.progress.madeUp),
    estimated: structures.filter((s) => s.placement === 'estimated')
  };
}

/** Reads the data files next to the page. "no-cache" means: ask the server whether the copy is still current. */
export const loadFromSite = () => loadDataset(async (path) => {
  const res = await fetch(new URL('../../data/' + path, import.meta.url), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`data/${path} could not be loaded (${res.status})`);
  return res.json();
});
