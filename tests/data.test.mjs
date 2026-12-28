import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadReference } from '../tools/reference/load.mjs';
import { readData } from '../tools/lib.mjs';
import { validateData } from '../tools/validate-data.mjs';

test('the data files are valid', async () => assert.deepEqual(await validateData(), []));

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
    ['site.overrides.json', (d) => { d.roofUnits.b999 = [0, 0]; }, /no building "b999"/]
  ];
  for (const [path, change, expected] of cases) assert.match((await withChange(path, change)).join('\n'), expected);
});

test('the map layers hold the same shapes as the design', async () => {
  const { layers } = await readData('site.geo.json'), { roofUnits, labels } = await readData('site.overrides.json');
  const geo = JSON.parse(JSON.stringify(loadReference().geo));
  const outlines = (list) => list.map((x) => x.outline);
  assert.deepEqual(layers.buildings.map((b) => [b.height, ...b.outline]), geo.b);
  assert.deepEqual(layers.roads.map((r) => [r.width, ...r.line]), geo.r);
  assert.deepEqual(layers.rivers.map((r) => [r.width, ...r.line]), geo.v);
  assert.deepEqual(layers.parking.map((p) => [p.angle, ...p.outline]), geo.p);
  assert.deepEqual([layers.water, layers.construction, layers.woodland, layers.substations].map(outlines), [geo.w, geo.c, geo.t, geo.s]);
  assert.deepEqual([layers.trees, roofUnits.b01], [geo.e, geo.u]);
  assert.deepEqual(labels.map((l) => [l.text, ...l.at, l.height]), geo.l);
});
