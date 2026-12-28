// Everything the pages count. It is all derived from the catalog's metrics and the progress log, so a new
// metric or stage shows up in every row, chart, change list and milestone by itself.

export function buildStats(dataset) {
  const { flights, structures } = dataset, cache = new Map();

  // Per structure and metric: how many were done on each flight, and which share of the whole that is. The share
  // goes by size, square metres or metres of wall, so it does not depend on how a building is divided into bays.
  const of = (s) => {
    if (!cache.has(s.id)) cache.set(s.id, count(s, flights.list.length));
    return cache.get(s.id);
  };
  const done = (s, m, k) => of(s).done.get(m.id)[k];
  const total = (s, m) => of(s).total.get(m.id);
  /** null while nothing is known yet */
  const share = (s, m, k) => (s.progress.known(k) ? of(s).share.get(m.id)[k] : null);
  const gain = (s, m, k) => (k > s.progress.from ? done(s, m, k) - done(s, m, k - 1) : 0);
  // a structure without floors has no floor decks to count
  const metricsOf = (s) => s.kind.metrics.filter((m) => total(s, m) > 0);
  const percent = (v) => (v === null ? '–' : Math.round(v * 100) + '%');
  const signed = (n) => (n > 0 ? '+' : '−') + Math.abs(n);

  const api = {
    metricsOf, share, gain, total, done,
    /** One row per metric: the share done, and what this flight added. */
    rows: (s, k) => metricsOf(s).map((m) => {
      const d = gain(s, m, k);
      return { id: m.id, name: m.name, share: share(s, m, k), percent: percent(share(s, m, k)), delta: d ? `${signed(d)} ${m.unit} on this flight` : !s.progress.known(k) ? 'Not recorded yet' : s.progress.looked(k) ? 'No change on this flight' : 'This flight has not been looked at yet' };
    }),
    /** One row per structure, with the metric that stands for the whole of it. */
    siteRows: (k) => structures.map((s) => ({ id: s.id, name: s.name, percent: percent(share(s, s.kind.headline, k)), note: s.progress.known(k) ? `${s.kind.headline.name}, ${s.bays.length} bays tracked` : 'Not recorded yet', madeUp: s.progress.madeUp })),
    /** What one flight changed in a structure, as text. Empty if nothing did. A change that no metric counts,
        such as rebar being placed, is still mentioned: the model highlights those bays too. */
    changeText: (s, k) => metricsOf(s).map((m) => [m, gain(s, m, k)]).filter(([, d]) => d).map(([m, d]) => `${m.name.toLowerCase()} ${signed(d)}`).join(', ')
      || movedText(of(s).moved[k]),
    changes: (k) => structures.map((s) => ({ id: s.id, name: s.name, text: api.changeText(s, k), madeUp: s.progress.madeUp })).filter((c) => c.text),
    /** What to say about a flight without changes. */
    silence: (k) => (structures.some((s) => !s.progress.looked(k)) ? 'Nobody has noted yet what this flight shows.' : k ? 'Nothing changed between this flight and the one before.' : 'This is the first flight in the record, so there is nothing to compare it with.'),
    /** The number of bays on the whole site where anything changed. */
    moved: (k) => structures.reduce((n, s) => n + of(s).moved[k], 0),
    /** The first flight on which each milestone was reached, in order of date. */
    milestones: (s) => s.kind.milestones.filter((m) => total(s, m) > 0)
      .map((m) => ({ id: m.id, text: m.milestone, flight: of(s).done.get(m.id).findIndex((n) => n > 0) }))
      .filter((m) => m.flight >= 0).sort((a, b) => a.flight - b.flight)
      .map((m) => ({ ...m, date: dateOf(flights, m.flight, s.progress.from) })),
    /** The share done on every flight: the points of a chart line. */
    series: (s, m) => flights.list.map((_, k) => share(s, m, k))
  };
  return api;
}

const movedText = (n) => (n ? `${n} ${n === 1 ? 'bay' : 'bays'} moved to the next stage` : '');

/** The first flight in a record only shows what already stood there, so its date is a "by", not an "on". */
export const dateOf = (flights, k, from = 0) => (k === from ? 'By ' : '') + flights.list[k].label;

function count(s, flightCount) {
  const metrics = [...new Set([...s.kind.metrics, ...s.kind.milestones, s.kind.headline])], flights = Array.from({ length: flightCount }, (_, k) => k);
  const sizeOf = (part, bay) => (part.side === undefined ? bay.length * bay.width : part.part.startsWith('row') ? bay.length : bay.width);
  const parts = s.parts.flatMap((part, p) => s.bays.filter((b) => part.in(b)).map((b) => ({ element: part.element.id, p, bay: b.index, size: sizeOf(part, b) })));
  const out = { done: new Map(), total: new Map(), share: new Map(), moved: new Uint32Array(flightCount) }, sum = (list) => list.reduce((n, x) => n + x.size, 0);
  for (const m of metrics) {
    const mine = parts.filter((x) => x.element === m.element), whole = sum(mine), reached = flights.map((k) => mine.filter((x) => s.progress.at(x.p, x.bay, k) >= m.min));
    out.total.set(m.id, mine.length);
    out.done.set(m.id, reached.map((list) => list.length));
    out.share.set(m.id, reached.map((list) => (whole ? sum(list) / whole : 0)));
  }
  for (let k = 1; k < flightCount; k++) out.moved[k] = s.bays.filter((b) => s.progress.changed(b.index, k)).length;
  return out;
}
