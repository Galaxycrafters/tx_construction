// Everything the pages count. It is all derived from the catalog's metrics and the progress log, so a new
// metric or stage shows up in every row, chart, change list and milestone by itself.

export function buildStats(dataset) {
  const { flights, structures } = dataset, cache = new Map();

  // per structure and metric: how many there are in total, and how many were done on each flight
  const of = (s) => {
    if (!cache.has(s.id)) cache.set(s.id, count(s, flights.list.length));
    return cache.get(s.id);
  };
  const done = (s, m, k) => of(s).done.get(m.id)[k];
  const total = (s, m) => of(s).total.get(m.id);
  const share = (s, m, k) => done(s, m, k) / total(s, m);
  const gain = (s, m, k) => (k > 0 ? done(s, m, k) - done(s, m, k - 1) : 0);
  // a structure without floors has no floor decks to count
  const metricsOf = (s) => s.kind.metrics.filter((m) => total(s, m) > 0);
  const percent = (v) => Math.round(v * 100) + '%';
  const signed = (n) => (n > 0 ? '+' : '−') + Math.abs(n);

  const api = {
    metricsOf, share, gain, total, done,
    /** One row per metric: the share done, and what this flight added. */
    rows: (s, k) => metricsOf(s).map((m) => {
      const d = gain(s, m, k);
      return { id: m.id, name: m.name, share: share(s, m, k), percent: percent(share(s, m, k)), delta: d ? `${signed(d)} ${m.unit} on this flight` : 'No change on this flight' };
    }),
    /** One row per structure, with the metric that stands for the whole of it. */
    siteRows: (k) => structures.map((s) => ({ id: s.id, name: s.name, percent: percent(share(s, s.kind.headline, k)), note: `${s.kind.headline.name}, ${s.bays.length} bays tracked` })),
    /** What one flight changed in a structure, as text. Empty if nothing did. A change that no metric counts,
        such as rebar being placed, is still mentioned: the model highlights those bays too. */
    changeText: (s, k) => metricsOf(s).map((m) => [m, gain(s, m, k)]).filter(([, d]) => d).map(([m, d]) => `${m.name.toLowerCase()} ${signed(d)}`).join(', ')
      || movedText(of(s).moved[k]),
    changes: (k) => structures.map((s) => ({ id: s.id, name: s.name, text: api.changeText(s, k) })).filter((c) => c.text),
    /** The number of bays on the whole site where anything changed. */
    moved: (k) => structures.reduce((n, s) => n + of(s).moved[k], 0),
    /** The first flight on which each milestone was reached, in order of date. */
    milestones: (s) => s.kind.milestones.filter((m) => total(s, m) > 0)
      .map((m) => ({ id: m.id, text: m.milestone, flight: of(s).done.get(m.id).findIndex((n) => n > 0) }))
      .filter((m) => m.flight >= 0).sort((a, b) => a.flight - b.flight)
      .map((m) => ({ ...m, date: dateOf(flights, m.flight) })),
    /** The share done on every flight: the points of a chart line. */
    series: (s, m) => flights.list.map((_, k) => share(s, m, k))
  };
  return api;
}

const movedText = (n) => (n ? `${n} ${n === 1 ? 'bay' : 'bays'} moved to the next stage` : '');

/** The first flight only shows what already stood there, so its date is a "by", not an "on". */
export const dateOf = (flights, k) => (k === 0 ? 'By ' : '') + flights.list[k].label;

function count(s, flightCount) {
  const metrics = [...new Set([...s.kind.metrics, ...s.kind.milestones, s.kind.headline])];
  const parts = s.parts.map((part, p) => ({ part, p, bays: s.bays.filter((b) => part.in(b)).map((b) => b.index) }));
  const out = { done: new Map(), total: new Map(), moved: new Uint32Array(flightCount) };
  for (const m of metrics) {
    const mine = parts.filter((x) => x.part.element.id === m.element);
    out.total.set(m.id, mine.reduce((n, x) => n + x.bays.length, 0));
    out.done.set(m.id, Array.from({ length: flightCount }, (_, k) => mine.reduce((n, x) => n + x.bays.filter((b) => s.progress.at(x.p, b, k) >= m.min).length, 0)));
  }
  for (let k = 1; k < flightCount; k++) out.moved[k] = s.bays.filter((b) => s.progress.changed(b.index, k)).length;
  return out;
}
