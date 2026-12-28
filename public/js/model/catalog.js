// The stage catalog (data/catalog.json), indexed for lookups.
// A stage is stored as its position in the element's list, counted from 1; 0 means nothing is there yet.

export function buildCatalog(raw) {
  const elements = raw.elements.map((e, index) => ({
    ...e, index,
    stages: e.stages.map((s, i) => ({ ...s, element: e.id, value: i + 1 })),
    valueOf: new Map(e.stages.map((s, i) => [s.id, i + 1]))
  }));
  const element = lookup('element', elements.map((e) => [e.id, e]));
  const metrics = raw.metrics.map((m) => {
    const min = element(m.element).valueOf.get(m.atLeast);
    if (!min) throw new Error(`Metric "${m.id}": element "${m.element}" has no stage "${m.atLeast}"`);
    return { ...m, min };
  });
  const metric = lookup('metric', metrics.map((m) => [m.id, m]));
  const kinds = Object.entries(raw.kinds).map(([id, k]) => [id, {
    ...k, id,
    elements: k.elements.map(element).sort((a, b) => a.index - b.index),
    metrics: k.metrics.map(metric), headline: metric(k.headline), milestones: k.milestones.map(metric)
  }]);
  return { elements, element, metrics, metric, kind: lookup('kind', kinds) };
}

function lookup(what, entries) {
  const map = new Map(entries);
  return (id) => { if (!map.has(id)) throw new Error(`The catalog has no ${what} "${id}"`); return map.get(id); };
}
