// Changes to an observed progress log, for the recording page (tools/record). Every function returns a new log and leaves the old one alone.
import { buildProgress } from './progress.js';

export const startRecord = (structure) => ({ structure: structure.id, modelRev: structure.modelRev, basis: 'observed', flights: [] });

export const entryOf = (log, flight) => log.flights.find((f) => f.flight === flight) || null;

const put = (log, flights, entry) => ({ ...log, flights: [...log.flights.filter((f) => f.flight !== entry.flight), entry].sort((a, b) => flights.indexOf(a.flight) - flights.indexOf(b.flight)) });

/** Notes that a flight was looked at, also when it showed no change. */
export const look = (log, flights, flight) => (entryOf(log, flight) ? log : put(log, flights, { flight, updates: [] }));
/** As if nobody had looked at the flight. */
export const forget = (log, flight) => ({ ...log, flights: log.flights.filter((f) => f.flight !== flight) });
/** Takes back one line of a flight. */
export const removeUpdate = (log, flight, index) => ({ ...log, flights: log.flights.map((f) => (f.flight === flight ? { ...f, updates: f.updates.filter((_, i) => i !== index) } : f)) });

/**
 * Notes that parts of some bays are at a stage on a flight. `parts` are keys like "roof", "floors/2" or "walls/row-";
 * `stage` is null for "not there"; `seen` the second in the video, if known. What must be there before it (see
 * "after" in the catalog) is noted along with it. Returns { log, changed, missing }: how many bays it changed, and
 * how many do not have the part, such as a wall on the inside.
 */
export function setStage(log, structure, flights, flight, { parts, stage, bays, seen }) {
  const k = flights.indexOf(flight), noted = look(log, flights, flight), { at } = buildProgress(structure, noted, flights), entry = entryOf(noted, flight);
  const before = (p, b) => (k ? at(p, b, k - 1) : 0), now = new Map(), id = (p, b) => p + ',' + b;
  for (const u of entry.updates) {
    const p = structure.partIndex.get(u.part ? `${u.element}/${u.part}` : u.element);
    for (const name of u.bays) { const b = structure.bayIndex.get(name); now.set(id(p, b), { p, b, value: at(p, b, k), seen: u.seen }); }
  }
  const touched = new Set();
  let missing = 0;
  const set = (key, wanted, b, atLeast) => {
    const p = structure.partIndex.get(key), part = structure.parts[p];
    if (!part || !part.in(structure.bays[b])) { if (!atLeast) missing++; return; }
    const value = wanted === null ? 0 : part.element.valueOf.get(wanted), has = now.get(id(p, b))?.value ?? before(p, b);
    if (atLeast ? has < value : has !== value) { now.set(id(p, b), { p, b, value, seen }); touched.add(b); }
    if (value) for (const [element, needed] of part.element.after ?? []) set(element, needed, b, true);
  };
  for (const name of bays) for (const key of parts) set(key, stage, structure.bayIndex.get(name), false);

  // one line for all bays that got the same stage at the same moment; what is as it was on the flight before goes
  const lines = new Map();
  for (const { p, b, value, seen: moment } of [...now.values()].filter((x) => x.value !== before(x.p, x.b)).sort((x, y) => x.p - y.p || x.value - y.value || x.b - y.b)) {
    const line = [p, value, moment].join(), { element, part } = structure.parts[p];
    if (!lines.has(line)) lines.set(line, { element: element.id, ...(part && { part }), stage: value ? element.stages[value - 1].id : null, ...(moment !== undefined && { seen: moment }), bays: [] });
    lines.get(line).bays.push(structure.bays[b].id);
  }
  return { log: put(noted, flights, { flight, updates: [...lines.values()] }), changed: touched.size, missing };
}

/** 12:34 or 1:02:03 as seconds, or undefined when it is not a time. */
export function secondsOf(text) {
  if (!/^\d+(:[0-5]?\d){0,2}$/.test(text.trim())) return undefined;
  return text.trim().split(':').reduce((sum, v) => sum * 60 + Number(v), 0);
}
export const clockOf = (s) => { const two = (v) => String(v).padStart(2, '0'), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
