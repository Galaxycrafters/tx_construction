// The site's numbers and words have to be the ones the design shows, for every structure and flight.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeBay } from '../public/js/core/bay.js';
import { loadDataset } from '../public/js/core/dataset.js';
import { buildStats } from '../public/js/core/stats.js';
import { bayName } from '../public/js/model/structure.js';
import { loadReference } from '../tools/reference/load.mjs';
import { readData } from '../tools/lib.mjs';

const T = loadReference(), plain = (x) => JSON.parse(JSON.stringify(x));
const data = await loadDataset(readData), stats = buildStats(data);
const real = data.structures.some((s) => s.progress.basis !== 'illustrative' || s.modelRev !== 1);
const parity = (name, run) => test(name, { skip: real && 'the site no longer shows the design\'s schedule' }, run);
const flights = data.flights.list.map((_, k) => k), dateFor = (k) => data.flights.list[k].label;

parity('flights and month marks', () => {
  assert.deepEqual(flights.map(dateFor), flights.map(T.dateOf));
  assert.equal(data.flights.last, T.LAST);
  for (const axis of ['date', 'step']) assert.deepEqual(data.flights.months.map((m) => ({ name: m.name, left: (m[axis] * 100).toFixed(2) + '%' })), plain(T.months));
});

parity('progress rows, structure cards and change lists', () => {
  for (const k of flights) {
    assert.deepEqual(stats.siteRows(k).map((r) => [r.id, r.name, r.percent, r.note]), plain(T.siteRows(k)).map((r) => [r.id, r.name, r.pct, r.note]));
    // Where the design highlights bays but has no words for the change, we do say something.
    const wordless = (c) => /^\d+ bays? moved to the next stage$/.test(c.text);
    assert.deepEqual(stats.changes(k).filter((c) => !wordless(c)), plain(T.changes(k)));
    for (const c of stats.changes(k).filter(wordless)) assert.equal(parseInt(c.text, 10), T.series(T.struct(c.id))[k].moved);
    assert.equal(stats.moved(k), T.moved(k));
    for (const s of data.structures) {
      assert.deepEqual(stats.rows(s, k).map((r) => [r.name, r.percent, r.delta]), plain(T.rows(T.struct(s.id), k)).map((r) => [r.name, r.pct, r.delta]));
    }
  }
});

parity('milestones', () => {
  for (const s of data.structures) {
    const mine = stats.milestones(s).map((m) => [m.flight, m.text]), ref = plain(T.milestones(T.struct(s.id))).map((m) => [m.k, m.text]);
    assert.deepEqual(mine, ref);
  }
});

parity('the state and history of every bay', () => {
  for (const s of data.structures) {
    const ref = T.struct(s.id);
    for (let i = 0; i < ref.nx; i++) for (let j = 0; j < ref.ny; j++) for (const k of [0, 9, 20, 31, 37]) {
      const mine = describeBay(data, s, bayName(i, j), k, 99), theirs = plain(T.bay(ref, i, j, k));
      assert.equal(mine.title, theirs.title);
      assert.equal(mine.now, theirs.now);
      // The design knows things about the time before the first flight. A log of flights does not, so there
      // only what stood on the first flight counts. Its list stops after seven lines.
      const expected = theirs.events.filter((e) => e.date !== dateFor(0)), cut = theirs.events.length === 7 ? theirs.events[6].date : null;
      const lines = (list) => list.map((e) => `${e.date}: ${e.text}`), got = mine.events.filter((e) => e.flight > 0);
      const cutFlight = cut ? flights.find((f) => dateFor(f) === cut) : 0;
      assert.deepEqual(lines(got.filter((e) => e.flight > cutFlight)).sort(), lines(expected.filter((e) => e.date !== cut)).sort());
      for (const line of lines(expected)) assert.ok(lines(got).includes(line), `${mine.title}: ${line}`);
    }
  }
});
