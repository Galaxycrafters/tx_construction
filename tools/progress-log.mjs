// Writes a progress log from a table of stages: the opposite of public/js/core/progress.js.

/**
 * `at(p, bay, k)` is the stage number of part p of a bay on flight k; `flightIds` are the flights in order.
 * Returns the log with only what changed on each flight. `looked` has the ids of flights to keep without a change;
 * `seen(p, bay, k)` is where in the video a stage was seen, if anyone noted that.
 */
export function makeLog(structure, { basis, flightIds, at, looked = new Set(), seen = () => undefined }) {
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
        const moment = seen(p, bay, k), key = [value, moment].join();
        if (!byStage.has(key)) byStage.set(key, { value, moment, ids: [] });
        byStage.get(key).ids.push(bay.id);
      }
      return [...byStage.values()].sort((a, b) => a.value - b.value || (a.moment ?? 0) - (b.moment ?? 0))
        .map(({ value, moment, ids }) => ({ element: element.id, ...(part && { part }), stage: value ? element.stages[value - 1].id : null, ...(moment !== undefined && { seen: moment }), bays: ids }));
    });
    if (updates.length || looked.has(flight)) flights.push({ flight, updates });
  });
  return { structure: structure.id, modelRev: structure.modelRev, basis, flights };
}
