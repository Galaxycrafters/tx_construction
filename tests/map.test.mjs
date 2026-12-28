import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGeography } from '../public/js/model/geography.js';
import { buildSite } from '../public/js/model/site.js';
import { readData } from '../tools/lib.mjs';
import { difference, extract, simplify } from '../tools/osm-extract.mjs';

const { origin } = await readData('site.geo.json'), { toMap, toSite } = buildGeography(origin);

test('site coordinates and the map convert both ways', () => {
  assert.deepEqual(toMap(0, 0), { lat: origin.lat, lon: origin.lon });
  for (const [x, y] of [[1679, 1899], [-1800, -1500]]) { const { lat, lon } = toMap(x, y), p = toSite(lat, lon); assert.ok(Math.hypot(p[0] - x, p[1] - y) < 1e-6); }
  // two corners of the main building, as OpenStreetMap has them (way 990257143) and as the design does
  assert.deepEqual(toSite(30.2257056, -97.6168843).map(Math.round), [184, 422]);
  assert.deepEqual(toSite(30.22576, -97.6204623).map(Math.round), [-160, 428]);
});

// a little map, drawn in site coordinates
let number = 0;
const way = (tags, ...points) => ({ type: 'way', id: ++number, tags, geometry: points.map(([x, y]) => toMap(x, y)) });
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const run = (elements, options) => { return extract({ osm3s: { timestamp_osm_base: '2026-12-28T12:00:00Z' }, elements }, { origin, ...options }); };
const ids = (list) => list.map((x) => x.id);

test('buildings: size, height, nesting and our own structures', () => {
  const big = way({ building: 'yes', height: '26.6' }, ...box(0, 0, 200, 100)), hall = way({ building: 'industrial' }, ...box(20, 20, 50, 50)), shed = way({ building: 'yes' }, ...box(300, 0, 10, 10));
  const levels = way({ building: 'yes', 'building:levels': '2' }, ...box(400, 0, 40, 40)), ours = way({ building: 'construction' }, ...box(1000, 0, 60, 60)), far = way({ building: 'yes' }, ...box(9000, 0, 60, 60));
  const { layers, mapDate } = run([shed, hall, big, levels, ours, far], { taken: [box(980, -20, 200, 200).slice(0, 4)] });
  assert.deepEqual(layers.buildings.map((b) => [b.id, b.height]), [['w' + big.id, 27], ['w' + levels.id, 8]]);
  assert.deepEqual(layers.buildings[0].outline, [0, 0, 200, 0, 200, 100, 0, 100]);
  assert.equal(mapDate, '2026-12-28');
});

test('homes are marked, by their kind or by the survey that measured them', () => {
  const kinds = [[{ building: 'house' }, true], [{ building: 'yes', height: '5.1' }, true], [{ building: 'yes' }, false], [{ building: 'yes', height: '5.1', name: 'Office' }, false], [{ building: 'yes', height: '12' }, false], [{ building: 'industrial', height: '5' }, false]];
  const ways = kinds.map(([tags], i) => way(tags, ...box(i * 50, 0, 18, 16))), { buildings } = run(ways).layers;
  kinds.forEach(([tags, house], i) => assert.equal(!!buildings.find((b) => b.id === 'w' + ways[i].id).house, house, JSON.stringify(tags)));
});

test('roads: width, shortest, loops, and pieces where one leaves the site', () => {
  const short = way({ highway: 'service' }, [0, 0], [100, 0]), long = way({ highway: 'service' }, [0, 0], [200, 0]), street = way({ highway: 'residential' }, [0, 0], [900, 0]);
  const loop = way({ highway: 'service' }, ...box(0, 0, 80, 60)), out = way({ highway: 'motorway' }, [3000, 0], [3100, 0], [3500, 0], [3100, 500], [3000, 500]);
  const { roads } = run([out, short, long, street, loop]).layers;
  assert.deepEqual(roads.map((r) => [r.id, r.width, r.line.length / 2]), [['w' + long.id, 5, 2], ['w' + loop.id, 5, 5], ['w' + out.id, 16, 2], [`w${out.id}-2`, 16, 2]]);
});

test('simplifying keeps every corner that matters', () => {
  assert.deepEqual(simplify([[0, 0], [50, 1], [100, 0], [100, 50]], 1.5), [[0, 0], [100, 0], [100, 50]]);
  assert.deepEqual(simplify([[0, 0], [50, 2], [100, 0], [100, 50]], 1.5), [[0, 0], [50, 2], [100, 0], [100, 50]]);
});

test('trees stay where they are, as long as their wood does', () => {
  const east = way({ natural: 'wood' }, ...box(0, 0, 200, 200)), west = way({ natural: 'wood' }, ...box(-500, 0, 200, 200)), pond = way({ natural: 'water' }, ...box(0, 0, 100, 200));
  const first = run([east, pond]), again = run([east, pond]);
  assert.equal(first.layers.trees.length / 3, 20);
  assert.deepEqual(first, again);
  for (let i = 0; i < first.layers.trees.length; i += 3) assert.ok(first.layers.trees[i] >= 100, 'no tree in the pond');
  const before = { layers: { ...first.layers, trees: [...first.layers.trees, 900, 900, 8] } };
  const both = run([east, west, pond], { before }).layers.trees;
  assert.deepEqual(both.slice(0, before.layers.trees.length), before.layers.trees);
  assert.equal(both.length / 3, 41);
  assert.deepEqual(run([west], { before }).layers.trees.slice(0, 3), [900, 900, 8]);
});

test('no trees on a building site, even where the map still shows a wood', () => {
  const wood = way({ natural: 'wood' }, ...box(0, 0, 400, 200)), ground = way({ landuse: 'construction' }, ...box(0, 0, 150, 200));
  const { trees } = run([wood, ground], { taken: [box(250, 0, 150, 200).slice(0, 4)] }).layers;
  assert.ok(trees.length > 0);
  for (let i = 0; i < trees.length; i += 3) assert.ok(trees[i] >= 150 && trees[i] <= 250, `a tree at ${trees[i]}, ${trees[i + 1]}`);
});

test('the difference between two extracts names what changed', () => {
  const a = way({ building: 'yes' }, ...box(0, 0, 50, 50)), b = way({ building: 'yes' }, ...box(100, 0, 50, 50)), c = way({ building: 'yes' }, ...box(200, 0, 50, 50));
  const taller = { ...a, tags: { building: 'yes', height: '20' } };
  assert.deepEqual(difference(run([a, b]), run([taller, c])).buildings, { added: ['w' + c.id], removed: ['w' + b.id], changed: ['w' + a.id] });
});

test('corrections by hand are laid over the map', () => {
  const geo = run([way({ building: 'yes' }, ...box(0, 0, 50, 50)), way({ building: 'yes' }, ...box(100, 0, 50, 50))]), [a, b] = ids(geo.layers.buildings);
  const site = buildSite(geo, { buildings: { [a]: { height: 40 }, [b]: { hide: true }, mine: { height: 7, outline: [0, 0, 9, 0, 9, 9] } }, parking: {} });
  assert.deepEqual(site.layers.buildings.map((x) => [x.id, x.height]), [[a, 40], ['mine', 7]]);
});
