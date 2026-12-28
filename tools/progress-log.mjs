// Writes a progress log from a table of stages: the opposite of public/js/core/progress.js.

/**
 * `at(p, bay, k)` is the stage number of part p of a bay on flight k; `flightIds` are the flights in order.
 * Returns the log with only what changed on each flight.
 */
export function makeLog(structure, { basis, flightIds, at }) {
  const flights = [], bays = [...structure.bays].sort((a, b) => structure.zones.indexOf(a.zone) - structure.zones.indexOf(b.zone) || a.row - b.row || a.col - b.col);
  const last = structure.parts.map(() => new Map());
  flightIds.forEach((flight, k) => {
    const updates = structure.parts.flatMap(({ element, part, in: has }, p) => {
      const byStage = new Map();
      for (const bay of bays) {
        if (!has(bay)) continue;
        const value = at(p, bay, k);
        if (value === (last[p].get(bay.id) ?? 0)) continue;
        last[p].set(bay.id, value);
        if (!byStage.has(value)) byStage.set(value, []);
        byStage.get(value).push(bay.id);
      }
      return [...byStage].sort(([a], [b]) => a - b).map(([value, ids]) => ({ element: element.id, ...(part && { part }), stage: value ? element.stages[value - 1].id : null, bays: ids }));
    });
    if (updates.length) flights.push({ flight, updates });
  });
  return { structure: structure.id, modelRev: structure.modelRev, basis, flights };
}
