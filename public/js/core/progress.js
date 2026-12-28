// The progress log of one structure (data/progress/<id>.json), unpacked into a table that answers
// "which stage was this part of this bay at on that flight?" in one lookup.
//
// The log is a list of updates per flight. An update says that a part of some bays was seen at a stage; it
// holds until a later update for the same part and bay. A stage can also go back: use "stage": null for removed.

export function buildProgress(structure, log, flights) {
  const where = `Progress of "${structure.id}"`;
  if (log.modelRev !== structure.modelRev) throw new Error(`${where} is recorded against model revision ${log.modelRev}, but the structure is at ${structure.modelRev}. Remap the log first: node tools/remap-bays.mjs ${structure.id}`);
  const bayCount = structure.bays.length, flightCount = flights.list.length;
  const table = structure.parts.map(() => new Uint8Array(bayCount * flightCount));

  const byFlight = new Map();
  for (const entry of log.flights) byFlight.set(flights.indexOf(entry.flight), entry.updates);
  for (let k = 0; k < flightCount; k++) {
    if (k > 0) for (const t of table) t.copyWithin(k * bayCount, (k - 1) * bayCount, k * bayCount);
    for (const u of byFlight.get(k) || []) {
      const key = u.part ? `${u.element}/${u.part}` : u.element, p = structure.partIndex.get(key);
      if (p === undefined) throw new Error(`${where}: "${key}" is not a part of this structure`);
      const part = structure.parts[p], value = u.stage === null ? 0 : part.element.valueOf.get(u.stage);
      if (value === undefined) throw new Error(`${where}: "${u.element}" has no stage "${u.stage}"`);
      for (const id of u.bays) {
        const b = structure.bayIndex.get(id);
        if (b === undefined || !part.in(structure.bays[b])) throw new Error(`${where}: there is no "${key}" in bay "${id}"`);
        table[p][k * bayCount + b] = value;
      }
    }
  }

  const at = (p, b, k) => table[p][k * bayCount + b];
  return {
    basis: log.basis,
    /** The stage of part number p of bay number b on flight number k. 0 is nothing yet. */
    at,
    /** Whether anything in the bay changed on the flight. The first flight is the starting point, not a change. */
    changed: (b, k) => k > 0 && table.some((t) => t[k * bayCount + b] !== t[(k - 1) * bayCount + b])
  };
}
