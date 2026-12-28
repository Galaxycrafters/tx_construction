// The tracked structures, bay by bay, on the flight that is shown.
import { contents, topLevel } from './elements.js';

export const structures = (dataset) => ({
  id: 'structures', name: 'Tracked structures',
  draw(f) { dataset.structures.forEach((s) => s.zones.forEach((zone) => drawZone(f, s, zone))); }
});

function drawZone(f, s, zone) {
  // neighbouring bays share their corners, so each one is worked out once per level
  const nodes = zone.nodes.map(([x, y]) => zone.levels.map((z) => f.point(x, y, z))), roofs = new Map();
  const roofed = (bay) => { if (!roofs.has(bay)) roofs.set(bay, contents(s, bay, f.flight).some((x) => x.drawer.casts && x.drawer.level(zone, x.stage, x.part) === zone.top)); return roofs.get(bay); };
  // A column under the roofs of all four bays around it is out of sight, unless one of them is open to the camera's side.
  const hidden = (bay, corner) => {
    const [dc, dr] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][corner], around = [bay, zone.bayAt(bay.col + dc, bay.row), zone.bayAt(bay.col, bay.row + dr), zone.bayAt(bay.col + dc, bay.row + dr)];
    return around.every((n) => n && roofed(n) && !n.sides.some((side) => side.outer && f.faces(side.normal, ...n.center)));
  };
  for (const bay of s.bays) {
    if (bay.zone !== zone) continue;
    const corners = bay.corners.map((n) => nodes[n]);
    if (corners.some((c) => !c[0])) continue;
    const px = f.scale(corners[0][0][2]);
    // with room for the shadow and a crooked view, but not for bays that are nowhere near the screen
    if (!f.visible(corners.flatMap((c) => [c[0], c[zone.top]]), 45 * px)) continue;
    // before the record starts there is only the grid: what stood there is not known
    if (!s.progress.known(f.flight)) {
      const ring = corners.map((c) => c[0]), chosen = f.bay && f.bay.structure === s.id && f.bay.id === bay.id;
      f.fill(ring, null, f.edge(0.35), 0.7);
      if (chosen) f.fill(ring, f.pal.selectFill, f.pal.select, 2.5);
      continue;
    }
    const inside = contents(s, bay, f.flight), top = topLevel(bay, inside), fine = corners.some((c) => c.includes(null)) ? 0 : f.fine(px);
    const b = {
      f, bay, zone, corners, px, fine, ring: (level) => corners.map((c) => c[level]), thin: Math.max(0.6, Math.min(2.2, 0.5 * px)),
      covered: new Set(inside.filter((x) => x.drawer.casts).map((x) => x.drawer.level(zone, x.stage, x.part))),
      hidden: fine ? corners.map((_, i) => hidden(bay, i)) : []
    };

    if (s.kind.showUndisturbed && !inside.length) f.fill(b.ring(0), f.pal.grass, f.edge(0.05), 0.5);
    for (const x of inside) if (x.drawer.flat) x.drawer.flat(b, x.stage, x.part);
    if (inside.some((x) => x.drawer.casts)) f.cast(bay.corners.map((n) => zone.nodes[n]), zone.levels[top]);

    const marks = () => {
      if (f.changes && s.progress.changed(bay.index, f.flight)) f.fill(b.ring(top), f.pal.changeFill, f.pal.change, 1.6);
      if (f.bay && f.bay.structure === s.id && f.bay.id === bay.id) { f.fill(b.ring(top), f.pal.selectFill, f.pal.halo, 5); f.fill(b.ring(top), null, f.pal.select, 2.5); }
    };
    if (!inside.some((x) => x.drawer.stand || x.drawer.face)) { marks(); continue; }
    f.stand(...bay.center, () => {
      for (const x of inside) if (x.drawer.stand) x.drawer.stand(b, x.stage, x.part);
      for (const x of inside) if (x.drawer.face) x.drawer.face(b, x.stage, x.part);
      marks();
    });
  }
}
