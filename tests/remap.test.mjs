import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildFlights } from '../public/js/core/flights.js';
import { buildProgress } from '../public/js/core/progress.js';
import { buildStats } from '../public/js/core/stats.js';
import { buildCatalog } from '../public/js/model/catalog.js';
import { buildStructure } from '../public/js/model/structure.js';
import { readDesign as readData } from '../tools/design-data.mjs';
import { remap } from '../tools/remap-bays.mjs';

const catalog = buildCatalog(await readData('catalog.json')), flights = buildFlights(await readData('flights.json'));
const real = async (id) => ({ def: await readData(`structures/${id}.json`), log: await readData(`progress/${id}.json`) });
const regrid = (def, change) => { const d = structuredClone(def); d.modelRev++; change(d); return d; };
const build = (def) => buildStructure(def, catalog);
/** The share done, per metric, on every flight. */
const course = (def, log) => { const s = { ...build(def) }; s.progress = buildProgress(s, log, flights); const stats = buildStats({ flights, structures: [s] }); return stats.metricsOf(s).map((m) => [m.id, stats.series(s, m)]); };
const same = (a, b) => a.forEach(([id, v], i) => { assert.equal(id, b[i][0]); v.forEach((x, k) => assert.ok(Math.abs(x - b[i][1][k]) < 1e-9, `${id} on flight ${k}: ${x} and ${b[i][1][k]}`)); });
const nothing = { empty: [], mixed: [], floors: [], sides: [] };

for (const id of ['optimus', 'chipfab', 'cortex', 'lonetree']) {
  test(`${id}: bays split in two and joined again have the history they started with`, async () => {
    const { def, log } = await real(id), half = regrid(def, (d) => { const z = d.zones[0]; z.columns = Array(z.columns.count * 2).fill(z.columns.size / 2); });
    const split = remap(build(def), build(half), log, flights);
    assert.deepEqual(split.report, nothing);
    assert.equal(split.log.modelRev, 2);
    // the building is as far along as it was, on every flight and by every measure
    same(course(half, split.log), course(def, log));

    const back = regrid(half, (d) => { d.zones = def.zones; }), joined = remap(build(half), build(back), split.log, flights);
    assert.deepEqual(joined.report, nothing);
    assert.deepEqual({ ...joined.log, modelRev: 1 }, log);
  });
}

test('the Optimus factory as two zones keeps its history', async () => {
  const { def, log } = await real('optimus'), [z] = def.zones, whole = build(def).zones[0];
  const two = regrid(def, (d) => {
    // the same ground: 19 columns with uneven sizes, and the other 18 as a zone of their own
    d.zones = [{ ...z, columns: [...Array(17).fill(25), 20, 30], center: whole.at(19 * 25 / 2, 150) }, { ...z, id: 'east', prefix: 'E-', columns: { count: 18, size: 25 }, center: whole.at(19 * 25 + 18 * 25 / 2, 150) }];
  });
  const { log: moved, report } = remap(build(def), build(two), log, flights), now = build(two);
  assert.deepEqual([report.empty, report.floors], [[], []]);
  // where the two zones meet, each has an outer side that the one building did not have
  assert.equal(report.sides.length, 24);
  const at = (d, l, bay, part, k) => { const s = build(d); return buildProgress(s, l, flights).at(s.partIndex.get(part), s.bayIndex.get(bay), k); };
  for (const k of [5, 20, 37]) {
    assert.equal(at(two, moved, 'B03', 'roof', k), at(def, log, 'B03', 'roof', k));
    assert.equal(at(two, moved, 'E-C04', 'foundation', k), at(def, log, 'C23', 'foundation', k));
  }
  assert.equal(now.bays.length, 444);
});

// a hall of two bays by one, for the rules one at a time
const hall = (change = {}) => ({ id: 'hall', name: 'Hall', kind: 'building', modelRev: 1, zones: [{ id: 'main', center: [0, 0], angle: 0, columns: { count: 2, size: 20 }, rows: { count: 1, size: 20 }, floors: [4], top: 10, ...change }] });
const seen = (...updates) => ({ structure: 'hall', modelRev: 1, basis: 'observed', flights: updates.map((u, i) => ({ flight: flights.list[i].id, updates: u })) });
const up = (element, stage, bays, part) => ({ element, ...(part && { part }), stage, bays });
const go = (from, to, log, options) => { const r = remap(build(from), build({ ...to, modelRev: 2 }), log, flights, options); return { ...r, updates: r.log.flights.map((f) => f.updates) }; };

test('a joined bay reaches a stage when more than half of it has', () => {
  const log = seen([up('foundation', 'poured', ['A01'])], [up('foundation', 'excavated', ['A02'])], [up('foundation', 'poured', ['A02'])]);
  const one = go(hall(), hall({ columns: [40] }), log);
  // the first flight was looked at, so it stays in the record, although less than half of the bay was poured
  assert.deepEqual(one.updates, [[], [up('foundation', 'excavated', ['A01'])], [up('foundation', 'poured', ['A01'])]]);
  assert.deepEqual(one.log.flights.map((f) => f.flight), ['2026-04-01', '2026-04-08', '2026-04-15']);
  const uneven = go(hall({ columns: [30, 10] }), hall({ columns: [40] }), seen([up('foundation', 'poured', ['A01'])]));
  assert.deepEqual(uneven.updates, [[up('foundation', 'poured', ['A01'])]]);
  assert.deepEqual(uneven.report.mixed, ['A01']);
});

test('a recorded flight without changes, and where things were seen, survive a new grid', () => {
  const log = seen([{ ...up('foundation', 'poured', ['A01', 'A02']), seen: 300 }], [], [{ ...up('foundation', null, ['A01']), seen: 410 }]);
  const r = go(hall(), hall({ columns: { count: 4, size: 10 } }), log);
  assert.deepEqual(r.updates, [[{ ...up('foundation', 'poured', ['A01', 'A02', 'A03', 'A04']), seen: 300 }], [], [{ ...up('foundation', null, ['A01', 'A02']), seen: 410 }]].map((u) => u.map(({ element, stage, seen: s, bays }) => ({ element, stage, seen: s, bays }))));
});

test('what is new has no history, and the report says so', () => {
  const r = go(hall(), hall({ columns: { count: 3, size: 20 }, center: [10, 0], floors: [4, 9.5], top: 14 }), seen([up('foundation', 'poured', ['A01', 'A02']), up('floors', 'placed', ['A01'], '1')]));
  assert.deepEqual(r.updates, [[up('foundation', 'poured', ['A01', 'A02']), up('floors', 'placed', ['A01'], '1')]]);
  assert.deepEqual(r.report.empty, ['A03']);
  assert.deepEqual(r.report.floors, ['floor 2 at 9.5 m']);
});

test('a floor keeps its history when one is added below it', () => {
  const r = go(hall({ floors: [8], top: 14 }), hall({ floors: [3, 8.4], top: 14 }), seen([up('floors', 'placed', ['A01', 'A02'], '1')]));
  assert.deepEqual(r.updates, [[up('floors', 'placed', ['A01', 'A02'], '2')]]);
});

test('walls follow the side they stand on, also when rows and columns swap', () => {
  const log = seen([up('walls', 'clad', ['A01', 'A02'], 'row-')]);
  // the same hall, described from its other end: columns run north now, so its south wall faces lower columns
  const r = go(hall(), hall({ angle: 90, columns: { count: 1, size: 20 }, rows: { count: 2, size: 20 } }), log);
  assert.deepEqual(r.updates, [[up('walls', 'clad', ['A01', 'B01'], 'col-')]]);
  assert.deepEqual(r.report.sides, []);
});

test('a structure that was put in another place keeps its history with --moved', () => {
  const log = seen([up('foundation', 'poured', ['A01']), up('walls', 'clad', ['A01'], 'col-')]), elsewhere = hall({ center: [500, 300], angle: 30 });
  assert.equal(go(hall(), elsewhere, log).report.empty.length, 2);
  assert.deepEqual(go(hall(), elsewhere, log, { moved: true }).updates, log.flights.map((f) => f.updates));
});

test('a stage that was taken back stays taken back', () => {
  const r = go(hall(), hall({ columns: { count: 4, size: 10 } }), seen([up('foundation', 'poured', ['A01'])], [up('foundation', null, ['A01'])]));
  assert.deepEqual(r.updates, [[up('foundation', 'poured', ['A01', 'A02'])], [up('foundation', null, ['A01', 'A02'])]]);
});

test('the command takes the old bays from git and asks for a new modelRev', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url)), dir = await mkdtemp(join(tmpdir(), 'remap-'));
  const run = (cmd, ...args) => { try { return execFileSync(cmd, args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' }); } catch (e) { return e.stdout + e.stderr; } };
  try {
    await Promise.all(['public/js', 'public/data', 'tools', 'package.json'].map((p) => cp(join(root, p), join(dir, p), { recursive: true })));
    run('git', 'init', '-q'); run('git', 'add', '-A'); run('git', '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'start');
    const file = join(dir, 'public/data/structures/cortex.json'), def = JSON.parse(await readFile(file, 'utf8')), log = join(dir, 'public/data/progress/cortex.json');
    const save = (d) => writeFile(file, JSON.stringify(d)), remapped = () => run('node', 'tools/remap-bays.mjs', 'cortex');
    assert.match(remapped(), /Nothing to do/);
    def.zones[0].columns = [50, 25, 25];
    await save(def);
    assert.match(remapped(), /modelRev is still 1. Raise it to 2 first/);
    def.modelRev = 2;
    await save(def);
    const before = await readFile(log, 'utf8');
    assert.match(run('node', 'tools/remap-bays.mjs', 'cortex', '--check'), /16 bays at revision 1, 12 at revision 2/);
    assert.equal(await readFile(log, 'utf8'), before);
    assert.match(remapped(), /Steel frame up +100% +-> +100%[^]*written/);
    assert.equal(JSON.parse(await readFile(log, 'utf8')).modelRev, 2);
    assert.match(remapped(), /at revision 2, like its bays. That revision is not committed yet/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
