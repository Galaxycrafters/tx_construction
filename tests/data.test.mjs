import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadReference } from '../tools/reference/load.mjs';
import { readData } from '../tools/lib.mjs';
import { validateData, validateRevisions } from '../tools/validate-data.mjs';

test('the data files are valid', async () => assert.deepEqual(await validateData(), []));

test('no bays changed without a new modelRev', async () => {
  assert.deepEqual(await validateRevisions(), []);
  const changed = await validateRevisions(async (p) => { const d = await readData(p); if (p === 'structures/cortex.json') d.zones[0].columns = [30, 20, 25, 25]; return d; });
  assert.match(changed.join('\n'), /cortex.json: the bays have changed, but modelRev is still 1/);
  // where it stands and how high it is are not part of the grid
  assert.deepEqual(await validateRevisions(async (p) => { const d = await readData(p); if (p === 'structures/cortex.json') { d.zones[0].center = [930, 990]; d.zones[0].top = 15; } return d; }), []);
});

// Runs the validator on the real data with one file changed.
const withChange = (path, change) => validateData(async (p) => {
  const data = await readData(p);
  if (p === path) change(data);
  return data;
});

test('the validator catches broken references', async () => {
  const cases = [
    ['progress/optimus.json', (d) => { d.flights[0].updates[0].bays.push('Z99'); }, /no "ground" in bay "Z99"/],
    ['progress/optimus.json', (d) => { d.flights[0].updates[0].stage = 'paved'; }, /no stage "paved"/],
    ['progress/optimus.json', (d) => { d.flights[0].flight = '2025-01-01'; }, /no flight "2025-01-01"/],
    ['progress/chipfab.json', (d) => { d.flights[0].updates[0] = { element: 'floors', part: '1', stage: 'placed', bays: ['A01'] }; }, /"floors\/1" is not a part/],
    ['progress/optimus.json', (d) => { d.flights[0].updates[0] = { element: 'walls', part: 'row-', stage: 'framing', bays: ['F10'] }; }, /no "walls\/row-" in bay "F10"/],
    ['structures/cortex.json', (d) => { d.modelRev = 2; }, /Remap the log/],
    ['structures/cortex.json', (d) => { d.kind = 'tunnel'; }, /no kind "tunnel"/],
    ['structures/cortex.json', (d) => { d.zones[0].omit = ['A09']; }, /not in zone "main"/],
    ['catalog.json', (d) => { d.elements[0].stages[0].colour = 'red'; }, /additional properties/],
    ['site.overrides.json', (d) => { d.roofUnits.w999 = [0, 0]; }, /no building "w999" to put roof units on/],
    ['site.overrides.json', (d) => { d.buildings.w999 = { height: 9 }; }, /no building "w999" on the map/],
    ['site.overrides.json', (d) => { d.parking.w999 = { angle: 9 }; }, /no car park "w999"/],
    ['site.geo.json', (d) => { d.layers.roads[1].id = d.layers.roads[0].id; }, /two features in "roads"/]
  ];
  for (const [path, change, expected] of cases) assert.match((await withChange(path, change)).join('\n'), expected);
});

test('the surroundings are where the design has them', async () => {
  const { layers } = await readData('site.geo.json'), [main] = layers.buildings, geo = loadReference().geo;
  const corners = (v) => Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i], v[2 * i + 1]]);
  // The main factory: the map can get more corners, but the ones the design has must not move.
  for (const [x, y] of corners([...geo.b[0]].slice(1))) assert.ok(corners(main.outline).some((p) => Math.hypot(p[0] - x, p[1] - y) <= 2), `no corner at ${x}, ${y}`);
});
