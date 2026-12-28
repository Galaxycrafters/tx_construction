import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCatalog } from '../public/js/model/catalog.js';
import { bayName, buildStructure, compassName } from '../public/js/model/structure.js';
import { loadReference } from '../tools/reference/load.mjs';
import { readData } from '../tools/lib.mjs';

const catalog = buildCatalog(await readData('catalog.json'));
const make = (...zones) => buildStructure({ id: 't', name: 'Test', kind: 'building', modelRev: 1, zones: zones.map((z, i) => ({ id: 'z' + i, center: [0, 0], angle: 0, columns: { count: 3, size: 10 }, rows: { count: 3, size: 10 }, top: 12, ...z })) }, catalog);
const outer = (s, id) => s.bays[s.bayIndex.get(id)].sides.filter((x) => x.outer).map((x) => x.id);

test('the bays stand where the design puts them', async () => {
  for (const ref of loadReference().structs) {
    const s = buildStructure(await readData(`structures/${ref.id}.json`), catalog), zone = s.zones[0];
    assert.equal(s.bays.length, ref.nx * ref.ny);
    assert.equal(zone.nodes.length, ref.nodes.length);
    zone.nodes.forEach((n, i) => n.forEach((v, axis) => assert.ok(Math.abs(v - ref.nodes[i][axis]) < 1e-6)));
    if (ref.kind === 'building') assert.deepEqual(zone.levels, [...ref.zs]);
    for (const [i, j] of [[0, 0], [ref.nx - 1, 0], [1, ref.ny - 1]]) {
      const bay = s.bays[s.bayIndex.get(bayName(i, j))], at = (c, r) => c * (ref.ny + 1) + r;
      assert.deepEqual(bay.corners, [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
    }
  }
});

test('bay names go on after row Z', () => assert.deepEqual([bayName(0, 0), bayName(8, 25), bayName(99, 26)], ['A01', 'Z09', 'AA100']));

test('only the outside of a structure has walls, also around a missing bay', () => {
  const s = make({ omit: ['A03'] });
  assert.equal(s.bays.length, 8);
  assert.deepEqual(outer(s, 'A01'), ['row-', 'col-']);
  assert.deepEqual(outer(s, 'B02'), []);
  assert.deepEqual(outer(s, 'A02'), ['row-', 'col+']);
  assert.deepEqual(outer(s, 'B03'), ['row-', 'col+']);
  assert.equal(s.zones[0].bayAt(2, 0), null);
});

test('bays can differ in size', () => {
  const s = make({ columns: [10, 20, 30], rows: [5, 5] });
  assert.deepEqual(s.bays.filter((b) => b.row === 0).map((b) => b.length), [10, 20, 30]);
  assert.deepEqual([s.zones[0].length, s.zones[0].width], [60, 10]);
  assert.deepEqual(s.bays[s.bayIndex.get('A03')].center, [15, -2.5]);
});

test('a structure can have several zones with floors of their own', () => {
  const s = make({ floors: [4, 8] }, { center: [100, 0], prefix: 'N-', floors: [6] });
  assert.equal(s.bays.length, 18);
  const second = s.parts[s.partIndex.get('floors/2')];
  assert.equal(second.in(s.bays[s.bayIndex.get('A01')]), true);
  assert.equal(second.in(s.bays[s.bayIndex.get('N-A01')]), false);
  assert.throws(() => make({}, { center: [100, 0] }), /same name/);
});

test('directions have compass names', () => assert.deepEqual([[0, 1], [1, 1], [0, -1], [-1, 0]].map(compassName), ['north', 'north-east', 'south', 'west']));
