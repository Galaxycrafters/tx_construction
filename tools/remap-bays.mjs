// Carries a structure's history over to a new grid of bays.
//   1. Change the bays in public/data/structures/<id>.json, and raise its modelRev.
//   2. node tools/remap-bays.mjs <id>            rewrite public/data/progress/<id>.json for the new bays
//      node tools/remap-bays.mjs <id> --check    only say what would happen
// The old bays come from git: the last committed file with the revision the log was made for. --old file.json
// takes them from a file instead. Add --moved when the structure was also put in another place or turned: the
// old and new bays are then laid on each other before they are compared.
//
// How the history is carried over:
//   - a new bay gets the history of the old bays it covers. It is at a stage once more than half of it is, so two
//     bays that become one are poured when both were. What no old bay covers counts as not started;
//   - a floor gets the history of the old floor at about the same height;
//   - an outer side gets the history of the old outer sides it lies along, by the same rule of more than half.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildFlights } from '../public/js/core/flights.js';
import { buildProgress } from '../public/js/core/progress.js';
import { buildStats } from '../public/js/core/stats.js';
import { buildCatalog } from '../public/js/model/catalog.js';
import { buildStructure } from '../public/js/model/structure.js';
import { DATA, formatLog, readData } from './lib.mjs';
import { makeLog } from './progress-log.mjs';
import { committed, sameGrid } from './revisions.mjs';

const FLOOR = 3;           // metres two floors may differ in height and still be the same floor
const SIDE = 12;           // metres an outer side may have moved and still be the same side
const HALF = 0.5 + 1e-6;   // "more than half"

// ---- shapes ----
const area = (p) => Math.abs(p.reduce((sum, a, i) => { const b = p[(i + 1) % p.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
/** What two convex outlines share. Both run counter-clockwise, as bays do. */
function overlap(p, q) {
  let out = p;
  for (let i = 0; i < q.length && out.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], side = ([x, y]) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]), next = [];
    out.forEach((c, j) => {
      const d = out[(j + 1) % out.length], sc = side(c), sd = side(d);
      if (sc >= 0) next.push(c);
      if ((sc > 0 && sd < 0) || (sc < 0 && sd > 0)) { const t = sc / (sc - sd); next.push([c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t]); }
    });
    out = next;
  }
  return out.length > 2 ? area(out) : 0;
}
/** The share of side p that lies along side q, or 0 if they face different ways or are too far apart. */
function along(p, q) {
  if (p.normal[0] * q.normal[0] + p.normal[1] * q.normal[1] < 0.9) return 0;
  const dx = p.b[0] - p.a[0], dy = p.b[1] - p.a[1], L = Math.hypot(dx, dy), at = (r) => ((r[0] - p.a[0]) * dx + (r[1] - p.a[1]) * dy) / L;
  const middle = [(q.a[0] + q.b[0]) / 2 - p.a[0], (q.a[1] + q.b[1]) / 2 - p.a[1]];
  if (Math.abs(middle[0] * p.normal[0] + middle[1] * p.normal[1]) > SIDE) return 0;
  const [u, v] = [at(q.a), at(q.b)].sort((a, b) => a - b);
  return Math.max(0, Math.min(L, v) - Math.max(0, u)) / L;
}
const cornersOf = (bay, move) => bay.corners.map((n) => move(bay.zone.nodes[n]));
const sideOf = (bay, i, move) => { const s = bay.sides[i], c = cornersOf(bay, move), o = move([0, 0]), n = move(s.normal); return { a: c[s.from], b: c[s.to], normal: [n[0] - o[0], n[1] - o[1]] }; };

/** Lays the first zone of the old structure on that of the new one. */
function moveOnto(old, now) {
  const [a, b] = [old.zones[0], now.zones[0]], turn = (b.angle - a.angle) * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn);
  return ([x, y]) => { const dx = x - a.center[0], dy = y - a.center[1]; return [b.center[0] + dx * c - dy * s, b.center[1] + dx * s + dy * c]; };
}

// ---- the remap ----
/**
 * `old` and `now` are built structures; `log` is the old one's. Returns { log, report }. The report has the bays
 * that got no history, the bays that were made of bays at different stages, and the floors and sides without a match.
 */
export function remap(old, now, log, flights, { moved = false } = {}) {
  const progress = buildProgress(old, log, flights), stay = (p) => p, move = moved ? moveOnto(old, now) : stay;
  const oldBays = old.bays.map((bay) => ({ bay, shape: cornersOf(bay, move) })), report = { empty: [], mixed: [], floors: new Set(), sides: [] };

  // for every bay and part of the new structure: which old bay and part count, and for how much of it
  const sources = now.bays.map((bay) => {
    const shape = cornersOf(bay, stay), size = area(shape);
    const under = oldBays.map((o) => ({ bay: o.bay, share: overlap(shape, o.shape) / size })).filter((o) => o.share > 1e-6);
    if (under.reduce((sum, o) => sum + o.share, 0) < HALF) report.empty.push(bay.id);
    return now.parts.map(({ element, floor, side, in: has }) => {
      if (!has(bay)) return [];
      if (side !== undefined) {
        const mine = sideOf(bay, side, stay);
        const found = old.bays.flatMap((b) => b.sides.flatMap((s, i) => { const share = s.outer ? along(mine, sideOf(b, i, move)) : 0; return share > 1e-6 ? [{ bay: b, share, part: old.partIndex.get(`${element.id}/${s.id}`) }] : []; }));
        if (found.reduce((sum, o) => sum + o.share, 0) < HALF) report.sides.push(`${bay.id} ${bay.sides[side].id}`);
        return found;
      }
      if (floor === undefined) return under.map((o) => ({ ...o, part: old.partIndex.get(element.id) }));
      const height = bay.zone.floors[floor - 1];
      return under.flatMap((o) => {
        const i = o.bay.zone.floors.reduce((best, h, j) => (Math.abs(h - height) < Math.abs((o.bay.zone.floors[best] ?? Infinity) - height) ? j : best), 0);
        if (Math.abs((o.bay.zone.floors[i] ?? Infinity) - height) <= FLOOR) return [{ ...o, part: old.partIndex.get(`${element.id}/${i + 1}`) }];
        report.floors.add(`floor ${floor} at ${height} m`);
        return [];
      });
    });
  });

  // the furthest stage that more than half of it has reached
  const at = (p, bay, k) => {
    const found = sources[bay.index][p].filter((s) => s.part !== undefined).map((s) => ({ share: s.share, value: progress.at(s.part, s.bay.index, k) }));
    return found.map((f) => f.value).sort((a, b) => b - a).find((v) => found.reduce((sum, f) => sum + (f.value >= v ? f.share : 0), 0) > HALF) ?? 0;
  };
  for (const bay of now.bays) {
    const differs = now.parts.some((_, p) => new Set(sources[bay.index][p].filter((s) => s.part !== undefined && s.share > 0.02).map((s) => progress.at(s.part, s.bay.index, flights.last))).size > 1);
    if (differs) report.mixed.push(bay.id);
  }
  // where it was seen comes from the old bay that makes up most of the new one
  const seen = (p, bay, k) => [...sources[bay.index][p]].filter((s) => s.part !== undefined).sort((a, b) => b.share - a.share).map((s) => progress.seen(s.part, s.bay.index, k)).find((v) => v !== undefined);
  const looked = new Set(log.basis === 'observed' ? log.flights.map((f) => f.flight) : []);
  return { log: makeLog(now, { basis: log.basis, flightIds: flights.list.map((f) => f.id), at, looked, seen }), report: { ...report, floors: [...report.floors] } };
}

/** How far along each metric is on a flight, as [name, percent]. */
export function shares(structure, log, flights) {
  const s = { ...structure, progress: buildProgress(structure, log, flights) };
  return buildStats({ flights, structures: [s] }).rows(s, flights.last).map((r) => [r.name, r.percent]);
}

// ---- the command ----
const some = (ids, most = 12) => ids.slice(0, most).join(', ') + (ids.length > most ? ` and ${ids.length - most} more` : '');

async function run() {
  const { values: args, positionals: [id] } = parseArgs({ allowPositionals: true, options: { check: { type: 'boolean' }, moved: { type: 'boolean' }, old: { type: 'string' } } });
  if (!id) throw new Error('Which structure? node tools/remap-bays.mjs <id> [--check] [--moved] [--old file.json]');
  const catalog = buildCatalog(await readData('catalog.json')), flights = buildFlights(await readData('flights.json'));
  const def = await readData(`structures/${id}.json`), log = await readData(`progress/${id}.json`);
  const before = args.old ? JSON.parse(await readFile(args.old, 'utf8')) : committed(id, log.modelRev)[0];
  if (!before && def.modelRev === log.modelRev) {
    console.log(`The log of "${id}" is at revision ${log.modelRev}, like its bays. That revision is not committed yet: commit it before you change the bays again, so its history can be carried over`);
    return;
  }
  if (!before) throw new Error(`Git has no version of structures/${id}.json with modelRev ${log.modelRev}, which the log was made for. Give the old file with --old`);
  if (before.modelRev !== log.modelRev) throw new Error(`The log was made for modelRev ${log.modelRev}, but the old file has ${before.modelRev}`);
  if (def.modelRev === log.modelRev) {
    if (sameGrid(before, def)) { console.log(`Nothing to do: the bays of "${id}" are the ones its log was made for`); return; }
    throw new Error(`The bays have changed, but modelRev is still ${def.modelRev}. Raise it to ${def.modelRev + 1} first`);
  }
  const old = buildStructure(before, catalog), now = buildStructure(def, catalog), result = remap(old, now, log, flights, { moved: args.moved }), { report } = result;

  console.log(`${def.name}: ${old.bays.length} bays at revision ${old.modelRev}, ${now.bays.length} at revision ${now.modelRev}`);
  const was = shares(old, log, flights), is = new Map(shares(now, result.log, flights));
  for (const [name, percent] of was) console.log(`  ${name.padEnd(24)}${percent.padStart(5)}  ->${(is.get(name) ?? 'gone').padStart(5)}`);
  if (report.empty.length) console.log(`Without history, as no old bay covers more than half of them: ${some(report.empty)}`);
  if (report.mixed.length) console.log(`Made of bays at different stages; they got the stage that more than half had reached: ${some(report.mixed)}`);
  if (report.floors.length) console.log(`No old floor within ${FLOOR} m: ${report.floors.join(', ')}`);
  if (report.sides.length) console.log(`Outer sides without an old one next to them: ${some(report.sides)}`);
  if (report.empty.length === now.bays.length) throw new Error('No bay kept its history. If the structure was put in another place, add --moved. Nothing was written');
  if (args.check) return;
  await writeFile(`${DATA}progress/${id}.json`, formatLog(result.log));
  console.log(`progress/${id}.json written`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run().catch((e) => { console.error(e.message); process.exit(1); });
