import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeBay } from '../public/js/core/bay.js';
import { loadDataset } from '../public/js/core/dataset.js';
import { buildFlights } from '../public/js/core/flights.js';
import { buildStats } from '../public/js/core/stats.js';
import { readData } from '../tools/lib.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('month marks follow unevenly spaced flights', () => {
  const f = buildFlights({ flights: ['2026-11-16', '2026-12-01', '2027-01-01', '2027-01-02'].map((date) => ({ id: date, date })) });
  assert.deepEqual(f.months.map((m) => m.name), ['Nov', 'Dec', 'Jan 2027']);
  f.months.forEach((m, i) => near(m.step, i / 3));
  near(f.months[1].date, 15 / 47);
});

test('one flight is enough', () => {
  const f = buildFlights({ flights: [{ id: '2026-04-01', date: '2026-04-01' }] });
  assert.deepEqual(f.months, [{ name: 'Apr', date: 0, step: 0 }]);
  assert.equal(f.shareByDate(0), 0);
});

// A small site of its own, so these do not depend on what the real files say.
const flights = ['2026-01-01', '2026-01-08', '2026-01-15'];
async function site(updates, { catalog = (c) => c, floors = [4], columns = { count: 2, size: 10 } } = {}) {
  const files = {
    'manifest.json': { structures: ['hall'] }, 'catalog.json': catalog(await readData('catalog.json')),
    'flights.json': { basis: 'observed', flights: flights.map((date) => ({ id: date, date })) },
    'site.geo.json': { layers: {} }, 'site.overrides.json': {},
    'structures/hall.json': { id: 'hall', name: 'Hall', kind: 'building', modelRev: 1, zones: [{ id: 'main', center: [0, 0], angle: 0, columns, rows: { count: 1, size: 10 }, floors, top: 8 }] },
    'progress/hall.json': { structure: 'hall', modelRev: 1, basis: 'observed', flights: updates.map((u, i) => ({ flight: flights[i], updates: u })).filter((f) => f.updates.length) }
  };
  const data = await loadDataset(async (p) => files[p]);
  return { data, hall: data.structure('hall'), stats: buildStats(data) };
}
const up = (element, stage, bays, part) => ({ element, stage, bays, ...(part && { part }) });

test('an update holds until the next one, and a stage can go back', async () => {
  const { data, hall, stats } = await site([[up('foundation', 'poured', ['A01', 'A02'])], [], [up('foundation', 'rebar', ['A02']), up('foundation', null, ['A01'])]]);
  assert.equal(data.illustrative, false);
  assert.deepEqual([0, 1, 2].map((k) => stats.rows(hall, k)[0].percent), ['100%', '100%', '0%']);
  assert.equal(stats.rows(hall, 2)[0].delta, '−2 bays on this flight');
  assert.deepEqual([0, 1, 2].map(stats.moved), [0, 0, 2]);
  assert.deepEqual(describeBay(data, hall, 'A01', 2).events.map((e) => `${e.date}: ${e.text}`), ['15 Jan 2026: Foundation taken away', 'By 1 Jan 2026: Foundation poured']);
});

test('a change that no metric counts is still a change', async () => {
  const { stats } = await site([[], [up('foundation', 'excavated', ['A01'])]]);
  assert.deepEqual(stats.changes(1), [{ id: 'hall', name: 'Hall', text: '1 bay moved to the next stage' }]);
});

test('a new stage in the catalog needs no code', async () => {
  const catalog = (c) => {
    c.elements.find((e) => e.id === 'roof').stages.push({ id: 'solar', now: 'solar panels on', history: 'Solar panels on', color: { tesla: '#123', spacex: '#456' } });
    c.metrics.push({ id: 'solar', name: 'Solar panels on', short: 'Solar', element: 'roof', atLeast: 'solar', unit: 'bays', milestone: 'First solar panels', color: '#123' });
    c.kinds.building.metrics.push('solar'); c.kinds.building.milestones.push('solar');
    return c;
  };
  const { data, hall, stats } = await site([[], [up('roof', 'solar', ['A02'])]], { catalog });
  assert.deepEqual(stats.rows(hall, 1).slice(-1).map((r) => [r.name, r.percent]), [['Solar panels on', '50%']]);
  assert.ok(stats.milestones(hall).some((m) => m.text === 'First solar panels' && m.date === '8 Jan 2026'));
  assert.match(describeBay(data, hall, 'A02', 1).now, /solar panels on/);
});

test('walls count per outer side, floors per deck', async () => {
  const { hall, stats } = await site([[]], { floors: [3, 6] });
  assert.deepEqual(hall.kind.metrics.map((m) => [m.id, stats.total(hall, m)]), [['foundations', 2], ['frame', 2], ['floors', 4], ['roof', 2], ['membrane', 2], ['walls', 6]]);
});

test('a bay is only "not started" when nothing is there', async () => {
  const { data, hall } = await site([[up('foundation', 'poured', ['A01'])]]);
  assert.equal(describeBay(data, hall, 'A01', 0).now, 'On 1 Jan 2026: foundation poured.');
  assert.equal(describeBay(data, hall, 'A02', 0).now, 'On 1 Jan 2026: Not started.');
});

test('progress goes by size, so large bays count for more', async () => {
  const { data, hall, stats } = await site([[up('foundation', 'poured', ['A01']), up('walls', 'clad', ['A01'], 'row-')]], { columns: [30, 10] });
  const row = (name) => stats.rows(hall, 0).find((r) => r.name === name).percent;
  assert.equal(row('Foundations poured'), '75%');
  // 30 of the 100 metres around it
  assert.equal(row('Walls closed'), '30%');
  assert.equal(stats.done(hall, data.catalog.metric('foundations'), 0), 1);
});
