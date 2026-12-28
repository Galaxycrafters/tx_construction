// The tracked structures, bay by bay, on the flight that is shown.
import { contents, topLevel } from './elements.js';

export const structures = (dataset) => ({
  id: 'structures', name: 'Tracked structures',
  draw(f) { dataset.structures.forEach((s) => s.zones.forEach((zone) => drawZone(f, s, zone))); }
});

function drawZone(f, s, zone) {
  // neighbouring bays share their corners, so each one is worked out once per level
  const nodes = zone.nodes.map(([x, y]) => zone.levels.map((z) => f.point(x, y, z)));
  for (const bay of s.bays) {
    if (bay.zone !== zone) continue;
    const corners = bay.corners.map((n) => nodes[n]);
    if (corners.some((c) => !c[0])) continue;
    const inside = contents(s, bay, f.flight), top = topLevel(bay, inside), px = f.scale(corners[0][0][2]);
    const b = { f, bay, zone, corners, px, ring: (level) => corners.map((c) => c[level]), thin: Math.max(0.6, Math.min(2.2, 0.5 * px)) };

    if (s.kind.showUndisturbed && !inside.length) f.fill(b.ring(0), f.pal.grass, f.edge(0.05), 0.5);
    for (const x of inside) if (x.drawer.flat) x.drawer.flat(b, x.stage, x.part);
    if (inside.some((x) => x.drawer.casts)) f.cast(bay.corners.map((n) => zone.nodes[n]), zone.levels[top]);

    const marks = () => {
      if (f.changes && s.progress.changed(bay.index, f.flight)) f.fill(b.ring(top), f.pal.changeFill, f.pal.change, 1.6);
      if (f.bay && f.bay.structure === s.id && f.bay.id === bay.id) { f.fill(b.ring(top), f.pal.selectFill, f.pal.halo, 5); f.fill(b.ring(top), null, f.pal.select, 2.5); }
    };
    if (!inside.some((x) => x.drawer.stand || x.drawer.face)) { marks(); continue; }
    f.stand(...bay.center, s.height / 2, () => {
      for (const x of inside) if (x.drawer.stand) x.drawer.stand(b, x.stage, x.part);
      for (const x of inside) if (x.drawer.face) x.drawer.face(b, x.stage, x.part);
      marks();
    });
  }
}
