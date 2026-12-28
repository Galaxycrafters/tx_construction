import assert from 'node:assert/strict';
import { after, before, describe, it, test } from 'node:test';
import { clockOf, entryOf, forget, look, removeUpdate, secondsOf, setStage, startRecord } from '../public/js/core/edit-log.js';
import { buildFlights } from '../public/js/core/flights.js';
import { buildProgress } from '../public/js/core/progress.js';
import { buildCatalog } from '../public/js/model/catalog.js';
import { buildStructure } from '../public/js/model/structure.js';
import { formatLog, readData } from '../tools/lib.mjs';
import { routes } from '../tools/record.mjs';
import { serve } from '../tools/serve.mjs';

const catalog = buildCatalog(await readData('catalog.json')), days = ['2026-12-07', '2026-12-09', '2026-12-11'], flights = buildFlights({ flights: days.map((date) => ({ id: date, date })) });
// two bays by two, with two floors
const hall = buildStructure({ id: 'hall', name: 'Hall', kind: 'building', modelRev: 1, zones: [{ id: 'main', center: [0, 0], angle: 0, columns: { count: 2, size: 10 }, rows: { count: 2, size: 10 }, floors: [4, 8], top: 12 }] }, catalog);
const at = (log, bay, part, day) => { const p = hall.partIndex.get(part), v = buildProgress(hall, log, flights).at(p, hall.bayIndex.get(bay), flights.indexOf(day)); return v ? hall.parts[p].element.stages[v - 1].id : null; };
const set = (log, day, parts, stage, bays, seen) => setStage(log, hall, flights, day, { parts: [parts].flat(), stage, bays, seen });
const lines = (log, day) => entryOf(log, day).updates.map((u) => [u.part ? `${u.element}/${u.part}` : u.element, u.stage, u.bays.join(' '), u.seen]);

test('a roof brings what must be under it', () => {
  const { log, changed } = set(startRecord(hall), days[0], 'roof', 'deck', ['A01', 'B01'], 754);
  assert.equal(changed, 2);
  assert.deepEqual(lines(log, days[0]), [['ground', 'cleared', 'A01 B01', 754], ['foundation', 'poured', 'A01 B01', 754], ['frame', 'complete', 'A01 B01', 754], ['roof', 'deck', 'A01 B01', 754]]);
});

test('what is under it is not set back when it was further already', () => {
  let { log } = set(startRecord(hall), days[0], 'ground', 'surfaced', ['A01']);
  ({ log } = set(log, days[1], 'foundation', 'rebar', ['A01']));
  assert.equal(at(log, 'A01', 'ground', days[1]), 'surfaced');
  assert.deepEqual(lines(log, days[1]), [['foundation', 'rebar', 'A01', undefined]]);
});

test('only what differs from the flight before is written down', () => {
  let { log } = set(startRecord(hall), days[0], 'foundation', 'poured', ['A01', 'A02']);
  const r = set(log, days[1], 'foundation', 'poured', ['A01', 'A02', 'B01']);
  assert.equal(r.changed, 1);
  assert.deepEqual(lines(r.log, days[1]), [['ground', 'cleared', 'B01', undefined], ['foundation', 'poured', 'B01', undefined]]);
  // saying it is as before after all leaves nothing, but the flight was looked at
  ({ log } = set(r.log, days[1], ['foundation', 'ground'], null, ['B01']));
  assert.deepEqual(entryOf(log, days[1]), { flight: days[1], updates: [] });
});

test('a mistake can be corrected, and taken back', () => {
  let { log } = set(startRecord(hall), days[0], 'roof', 'membrane', ['A01', 'A02'], 100);
  ({ log } = set(log, days[0], 'roof', 'deck', ['A02'], 200));
  assert.deepEqual(['A01', 'A02'].map((b) => at(log, b, 'roof', days[0])), ['membrane', 'deck']);
  assert.deepEqual(lines(log, days[0]).slice(-2), [['roof', 'deck', 'A02', 200], ['roof', 'membrane', 'A01', 100]]);
  const less = removeUpdate(log, days[0], 4);
  assert.deepEqual(['A01', 'A02'].map((b) => at(less, b, 'roof', days[0])), [null, 'deck']);
  assert.equal(entryOf(forget(log, days[0]), days[0]), null);
  assert.equal(at(log, 'A01', 'roof', days[0]), 'membrane', 'the old log is left alone');
});

test('walls only stand on the outside, and floors are set one by one or together', () => {
  // A02 has the sides row- and col+ on the outside
  const { log, changed, missing } = set(startRecord(hall), days[0], ['walls/row-', 'walls/col-'], 'sheathing', ['A02']);
  assert.deepEqual([changed, missing], [1, 1]);
  assert.equal(at(log, 'A02', 'walls/row-', days[0]), 'sheathing');
  const both = set(log, days[1], ['floors/1', 'floors/2'], 'placed', ['A02']).log;
  assert.deepEqual(lines(both, days[1]).map((l) => l[0]), ['floors/1', 'floors/2']);
});

test('flights stay in order, also when an earlier one is added later', () => {
  let log = look(startRecord(hall), flights, days[2]);
  ({ log } = set(log, days[0], 'foundation', 'poured', ['A01']));
  log = look(log, flights, days[1]);
  assert.deepEqual(log.flights.map((f) => f.flight), days);
  assert.equal(at(log, 'A01', 'foundation', days[2]), 'poured');
  assert.equal(look(log, flights, days[1]), log);
});

test('a moment in the video', () => {
  assert.deepEqual(['12:34', '1:02:03', '45', ' 5:00 '].map(secondsOf), [754, 3723, 45, 300]);
  assert.deepEqual(['', '12:75', 'soon', '12:'].map(secondsOf), [undefined, undefined, undefined, undefined]);
  assert.deepEqual([754, 3723, 5].map(clockOf), ['12:34', '1:02:03', '0:05']);
});

test('an empty record, and a flight without changes, are written so that they can be read again', () => {
  for (const log of [startRecord(hall), look(startRecord(hall), flights, days[0])]) assert.deepEqual(JSON.parse(formatLog(log)), log);
});

describe('saving', () => {
  let server, written;
  before(async () => { server = await serve(0, routes(async (id, text) => { written = { id, log: JSON.parse(text) }; })); });
  after(() => server.close());
  const newest = async () => (await readData('flights.json')).flights.at(-1).id;
  const good = async () => ({ structure: 'cortex', modelRev: (await readData('structures/cortex.json')).modelRev, basis: 'observed', flights: [{ flight: await newest(), updates: [{ element: 'foundation', stage: 'poured', seen: 12, bays: ['A01'] }] }] });
  const put = async (path, body, headers = {}) => { written = null; const res = await fetch(new URL(path, server.url), { method: 'PUT', headers: { 'content-type': 'application/json', origin: new URL(server.url).origin, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }); return { status: res.status, ...(await res.json()) }; };

  it('a record that fits the site is written', async () => {
    assert.equal((await put('/record/progress/cortex', await good())).status, 200);
    assert.deepEqual(written, { id: 'cortex', log: await good() });
  });
  it('one that does not is refused, and says why', async () => {
    const log = await good();
    log.flights[0].updates[0].bays = ['Z99'];
    const r = await put('/record/progress/cortex', log);
    assert.deepEqual([r.status, written], [422, null]);
    assert.match(r.problems.join(), /no "foundation" in bay "Z99"/);
    assert.equal((await put('/record/progress/cortex', { ...await good(), basis: 'illustrative' })).status, 422);
    assert.equal((await put('/record/progress/optimus', await good())).status, 422, 'the record of another structure');
    assert.equal((await put('/record/progress/moon', await good())).status, 422);
    assert.equal((await put('/record/progress/cortex', 'oops')).status, 400);
    assert.equal(written, null);
  });
  it('another website cannot write here', async () => {
    for (const headers of [{ origin: 'https://example.com' }, { origin: 'null' }, { 'content-type': 'text/plain' }]) assert.equal((await put('/record/progress/cortex', await good(), headers)).status, 403);
    assert.equal(written, null);
  });
});
