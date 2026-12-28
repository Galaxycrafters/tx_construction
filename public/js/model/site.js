// The surroundings: what comes from the map (site.geo.json) with what we add or correct by hand
// (site.overrides.json). Regenerating the first never touches the second.
import { buildGeography } from './geography.js';

export function buildSite(geo, overrides) {
  const mapped = geo.layers.buildings ?? [], fixes = overrides.buildings ?? {}, known = new Set(mapped.map((b) => b.id));
  const buildings = [
    ...mapped.map((b) => ({ ...b, ...fixes[b.id] })),
    ...Object.entries(fixes).filter(([id]) => !known.has(id)).map(([id, b]) => ({ id, ...b }))
  ].filter((b) => !b.hide);
  const parking = (geo.layers.parking ?? []).map((p) => ({ ...p, ...overrides.parking?.[p.id] }));
  return { ...overrides, attribution: geo.attribution, layers: { ...geo.layers, buildings, parking }, geography: buildGeography(geo.origin) };
}
