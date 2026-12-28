// The site's data with the design's own flights and progress in place of today's. Tests and the comparison with the
// design use it, so they do not depend on which flights there are by now.
import { buildCatalog } from '../public/js/model/catalog.js';
import { readData } from './lib.mjs';
import { designFlights, illustrate } from './make-illustrative.mjs';

const [catalog, flights, { structures }] = await Promise.all([readData('catalog.json').then(buildCatalog), readData('flights.json'), readData('manifest.json')]);
const files = new Map([['flights.json', { basis: 'illustrative', credit: flights.credit, channel: flights.channel, channelId: flights.channelId, since: flights.since, flights: designFlights }]]);
for (const id of structures) {
  const def = await readData(`structures/${id}.json`);
  files.set(`structures/${id}.json`, { ...def, modelRev: 1 });
  files.set(`progress/${id}.json`, illustrate(def, catalog, designFlights) ?? { structure: id, modelRev: 1, basis: 'illustrative', flights: [] });
}

/** Reads a data file, like readData. */
export const readDesign = async (path) => structuredClone(files.get(path) ?? await readData(path));
/** Makes a browser page, or all pages of a context, get this data from the site. */
export const serveDesign = (page) => page.route('**/data/**', (r) => { const file = files.get(new URL(r.request().url()).pathname.split('/data/')[1]); return file ? r.fulfill({ json: file }) : r.fallback(); });
