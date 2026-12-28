// Rebuilds public/data/site.geo.json, the surroundings of the site, from OpenStreetMap.
//   node tools/osm-extract.mjs                 fetch the map, say what changed, and write the file
//   node tools/osm-extract.mjs --check         only say what changed
//   node tools/osm-extract.mjs --from map.json use a saved answer instead of fetching (--save map.json saves one)
// What we add by hand is in site.overrides.json and is never touched.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildCatalog } from '../public/js/model/catalog.js';
import { buildGeography } from '../public/js/model/geography.js';
import { buildStructure } from '../public/js/model/structure.js';
import { DATA, formatGeo, readData } from './lib.mjs';

const SERVER = 'https://overpass-api.de/api/interpreter';

// The part of the map to take, in site coordinates: west, south, east, north.
const NEAR = [-1600, -1500, 2900, 2550], SITE = [-2000, -1800, 3200, 3100], WATER = [-2200, -1800, 3200, 3300], FAR = [-3200, -3000, 4300, 4300];

// How each layer is made. `min` is the smallest area in square metres, or length in metres, that is kept;
// `simplify` is how many metres a corner may be off before it is kept.
const ROADS = { motorway: 16, trunk: 16, primary: 13, secondary: 11, tertiary: 9, motorway_link: 8, trunk_link: 8, primary_link: 8, secondary_link: 8, tertiary_link: 8, unclassified: 8, service: 5 };
const SHORTEST = { service: 150 };
const RIVERS = { 'Colorado River': 95 }, STREAM = 12;
const LAYERS = {
  buildings: { is: (t) => t.building && t.building !== 'no', window: NEAR, min: 250, simplify: 1.5, extra: (t, p) => ({ height: heightOf(t, area(p)), ...(isHouse(t, area(p)) && { house: true }) }) },
  roads: { line: true, is: (t) => t.highway in ROADS && !t.tunnel, window: SITE, min: (t) => SHORTEST[t.highway] ?? 0, simplify: (t) => (t.highway === 'service' ? 4 : 3), extra: (t) => ({ width: ROADS[t.highway] }) },
  rivers: { line: true, is: (t) => t.waterway === 'river' && !t.tunnel, window: FAR, min: 0, simplify: 6, extra: (t) => ({ width: RIVERS[t.name] ?? STREAM }) },
  water: { is: (t) => t.natural === 'water', window: WATER, min: 3000, simplify: 5 },
  parking: { is: (t) => t.amenity === 'parking', window: NEAR, min: 1500, simplify: 2, extra: (t, p, simple) => ({ angle: mainDirection(simple) }) },
  construction: { is: (t) => t.landuse === 'construction', window: SITE, min: 300, simplify: 4 },
  woodland: { is: (t) => t.natural === 'wood', window: SITE, min: 2500, simplify: 8 },
  substations: { is: (t) => t.power === 'substation', window: SITE, min: 0, simplify: 4 }
};
const TREES = { each: 2000, radius: [7, 12] };    // one tree per so many square metres of woodland

// ---- shapes ----
const area = (p) => Math.abs(p.reduce((sum, a, i) => { const b = p[(i + 1) % p.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const length = (p) => p.reduce((sum, a, i) => sum + (i ? Math.hypot(a[0] - p[i - 1][0], a[1] - p[i - 1][1]) : 0), 0);
const middle = (p) => [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length);
const within = ([x, y], [w, s, e, n]) => x >= w && x <= e && y >= s && y <= n;
function inside([x, y], ring) {
  let on = false;
  ring.forEach((a, i) => { const b = ring.at(i - 1); if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) on = !on; });
  return on;
}
/** Drops every corner that is less than `most` metres off the line between its neighbours (Douglas-Peucker). */
export function simplify(p, most) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const off = p.map((q) => (L ? Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L : Math.hypot(q[0] - a[0], q[1] - a[1])));
  let far = 1;
  for (let i = 2; i < p.length - 1; i++) if (off[i] > off[far]) far = i;
  return off[far] > most ? [...simplify(p.slice(0, far + 1), most).slice(0, -1), ...simplify(p.slice(far), most)] : [a, b];
}
/** The direction of the longest side, in degrees from east, 1 to 180. Where the cars stand otherwise, site.overrides.json says so. */
function mainDirection(ring) {
  const [dx, dy] = ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; return [b[0] - a[0], b[1] - a[1]]; }).reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a));
  return Math.round((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 180) || 180;
}
function heightOf(tags, size) {
  const height = parseFloat(tags.height), levels = parseFloat(tags['building:levels']);
  if (height > 0) return Math.max(2, Math.round(height));
  if (levels > 0) return Math.round(levels * 3.5 + 1);
  return size < 1000 ? 5 : size < 5000 ? 9 : size < 20000 ? 12 : 16;
}

const HOUSES = ['house', 'detached', 'residential', 'semidetached_house', 'terrace', 'bungalow'];
/** The city's own survey put most homes on the map as just "yes", with a measured height. */
const isHouse = (t, size) => HOUSES.includes(t.building) || (t.building === 'yes' && !t.name && size < 450 && parseFloat(t.height) < 9);

// ---- the extract ----
/** `taken`: outlines where our own structures stand, so the map's version of them stays out. */
export function extract(osm, { origin, taken = [], before = null }) {
  const { toSite } = buildGeography(origin), layers = {};
  const ways = osm.elements.filter((e) => e.type === 'way' && e.tags && e.geometry).map((e) => ({ id: 'w' + e.id, tags: e.tags, points: e.geometry.map((g) => toSite(g.lat, g.lon)) })).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  for (const [name, rule] of Object.entries(LAYERS)) {
    layers[name] = ways.filter((w) => rule.is(w.tags)).flatMap((w) => (rule.line ? lines(w, rule) : outline(w, rule)));
  }
  layers.buildings.sort((a, b) => area(pairs(b.outline)) - area(pairs(a.outline)));
  layers.buildings = withoutNested(layers.buildings, taken);
  // wide roads last, so they lie on top where roads meet
  layers.roads.sort((a, b) => a.width - b.width);
  layers.trees = plant(layers, before, taken);
  return { schemaVersion: 1, source: 'OpenStreetMap', mapDate: osm.osm3s?.timestamp_osm_base?.slice(0, 10) ?? null, attribution: { text: 'Map data © OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright' }, origin, layers };
}

const flat = (p) => p.flatMap(([x, y]) => [Math.round(x) || 0, Math.round(y) || 0]);
const pairs = (v) => Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i], v[2 * i + 1]]);

function outline({ id, tags, points }, rule) {
  const [first, last] = [points[0], points.at(-1)];
  if (first[0] !== last[0] || first[1] !== last[1]) return [];
  const ring = points.slice(0, -1);
  if (area(ring) < rule.min || !within(middle(ring), rule.window)) return [];
  const simple = simplify(points, rule.simplify).slice(0, -1);
  return simple.length < 3 ? [] : [{ id, ...rule.extra?.(tags, ring, simple), outline: flat(simple) }];
}
// a road goes on until it leaves the window; one that comes back is a second piece
function lines({ id, tags, points }, rule) {
  const of = (v) => (typeof v === 'function' ? v(tags) : v), min = of(rule.min), most = of(rule.simplify), pieces = [[]];
  if (length(points) < min) return [];
  for (const p of points) if (within(p, rule.window)) pieces.at(-1).push(p); else if (pieces.at(-1).length) pieces.push([]);
  return pieces.filter((p) => p.length > 1).map((p, i) => ({ id: i ? `${id}-${i + 1}` : id, ...rule.extra(tags), line: flat(simplify(p, most)) }));
}
// halls that are drawn inside a building, and buildings where a tracked structure stands, are left out
function withoutNested(buildings, taken) {
  const kept = [];
  for (const b of buildings) {
    const at = middle(pairs(b.outline));
    if (![...taken, ...kept.map((k) => pairs(k.outline))].some((ring) => inside(at, ring))) kept.push(b);
  }
  return kept;
}

// Trees are decoration. One that stands stays where it is, as long as its wood is there, so a new extract does not
// reshuffle them all. Woodland without any gets new ones, always the same for the same piece of woodland.
// The map often still shows the woodland that a building site has replaced, so none are planted there.
function plant({ woodland, water, buildings, construction }, before, taken) {
  const woods = woodland.map((w) => ({ id: w.id, ring: pairs(w.outline) })), old = before?.layers.woodland.map((w) => pairs(w.outline)) ?? [], trees = [];
  for (let i = 0, t = before?.layers.trees ?? []; i < t.length; i += 3) {
    const at = [t[i], t[i + 1]];
    if (woods.some((w) => inside(at, w.ring)) || !old.some((ring) => inside(at, ring))) trees.push([...at, t[i + 2]]);
  }
  const blocked = [...taken, ...[...water, ...buildings, ...construction].map((x) => pairs(x.outline))], stood = [...trees];
  for (const { id, ring } of woods) {
    if (stood.some((t) => inside(t, ring))) continue;
    const next = random(id), xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]), pick = (v) => Math.min(...v) + next() * (Math.max(...v) - Math.min(...v));
    for (let left = Math.ceil(area(ring) / TREES.each), tries = left * 40; left && tries; tries--) {
      const at = [Math.round(pick(xs)), Math.round(pick(ys))], [r0, r1] = TREES.radius;
      if (inside(at, ring) && !blocked.some((b) => inside(at, b))) { trees.push([...at, r0 + Math.floor(next() * (r1 - r0 + 1))]); left--; }
    }
  }
  return trees.flat();
}
function random(seed) {
  let a = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** What differs between two extracts, by id: { layer: { added, removed, changed } }. */
export function difference(before, after) {
  const out = {};
  for (const name of Object.keys(LAYERS)) {
    const a = new Map(before.layers[name].map((x) => [x.id, JSON.stringify(x)])), b = new Map(after.layers[name].map((x) => [x.id, JSON.stringify(x)]));
    out[name] = { added: [...b.keys()].filter((id) => !a.has(id)), removed: [...a.keys()].filter((id) => !b.has(id)), changed: [...b.keys()].filter((id) => a.has(id) && a.get(id) !== b.get(id)) };
  }
  return out;
}

// ---- the command ----
async function fetchMap(origin) {
  const { toMap } = buildGeography(origin), sw = toMap(FAR[0], FAR[1]), ne = toMap(FAR[2], FAR[3]);
  const box = [sw.lat, sw.lon, ne.lat, ne.lon].map((v) => v.toFixed(5)).join(',');
  const query = `[out:json][timeout:50][bbox:${box}];(way["building"];way["highway"];way["waterway"="river"];way["natural"~"^(water|wood)$"];way["landuse"="construction"];way["amenity"="parking"];way["power"="substation"];);out geom;`;
  const res = await fetch(SERVER, { method: 'POST', headers: { 'user-agent': 'tx-construction-map-extract/1.0' }, body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`The map server answered ${res.status}. It is often busy: try again in a minute`);
  const osm = await res.json();
  if (osm.remark || !osm.elements?.length) throw new Error(`The map server sent an incomplete answer: ${osm.remark ?? 'nothing in it'}`);
  return osm;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values: args } = parseArgs({ options: { check: { type: 'boolean' }, from: { type: 'string' }, save: { type: 'string' } } });
  const before = await readData('site.geo.json'), overrides = await readData('site.overrides.json'), catalog = buildCatalog(await readData('catalog.json'));
  const structures = await Promise.all((await readData('manifest.json')).structures.map(async (id) => buildStructure(await readData(`structures/${id}.json`), catalog)));
  const taken = structures.flatMap((s) => s.zones.map((z) => [z.at(0, 0), z.at(z.length, 0), z.at(z.length, z.width), z.at(0, z.width)]));
  const osm = args.from ? JSON.parse(await readFile(args.from, 'utf8')) : await fetchMap(before.origin);
  if (args.save) await writeFile(args.save, JSON.stringify(osm));
  const after = extract(osm, { origin: before.origin, taken, before });

  for (const [name, d] of Object.entries(difference(before, after))) {
    const say = Object.entries(d).filter(([, ids]) => ids.length).map(([what, ids]) => `${ids.length} ${what}${ids.length <= 6 ? ` (${ids.join(', ')})` : ''}`);
    console.log(`${name.padEnd(13)}${String(after.layers[name].length).padStart(4)}  ${say.join(', ') || 'no change'}`);
  }
  console.log(`trees        ${String(after.layers.trees.length / 3).padStart(4)}  ${(after.layers.trees.length - before.layers.trees.length) / 3 || 'no'} more than before`);
  // corrections by hand that no longer have a building to correct
  const ids = new Set(after.layers.buildings.map((b) => b.id)), lost = [...Object.entries(overrides.buildings).filter(([id, b]) => !ids.has(id) && !b.outline).map(([id]) => id), ...Object.keys(overrides.roofUnits).filter((id) => !ids.has(id) && !overrides.buildings[id]?.outline)];
  if (lost.length) { console.error(`site.overrides.json still refers to ${lost.join(', ')}, no longer on the map. Nothing was written`); process.exit(1); }
  if (!args.check) { await writeFile(DATA + 'site.geo.json', formatGeo(after)); console.log('site.geo.json written'); }
}
