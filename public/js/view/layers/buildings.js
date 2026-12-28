// The buildings around the tracked structures.
import { SUN } from '../frame.js';

export const buildings = ({ site }) => {
  const list = site.layers.buildings.map(prepare);
  return {
    id: 'buildings', name: 'Buildings on the map',
    draw(f) {
      for (const b of list) {
        f.cast(b.pts, b.height);
        f.stand(b.center[0], b.center[1], b.height / 2, () => building(f, b, site.roofUnits[b.id]));
      }
    }
  };
};

// everything that does not depend on the camera: the walls with their outward normals
function prepare({ id, height, outline }) {
  const pts = [];
  for (let i = 0; i < outline.length; i += 2) pts.push([outline[i], outline[i + 1]]);
  const next = (i) => (i + 1) % pts.length;
  const area = pts.reduce((sum, p, i) => sum + p[0] * pts[next(i)][1] - pts[next(i)][0] * p[1], 0), out = area > 0 ? 1 : -1;
  const walls = pts.map((p, i) => {
    const q = pts[next(i)], ex = q[0] - p[0], ey = q[1] - p[1], L = Math.hypot(ex, ey) || 1, normal = [out * ey / L, -out * ex / L];
    return { i, j: next(i), normal, mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], lit: 0.7 + 0.3 * Math.max(0, normal[0] * SUN[0] + normal[1] * SUN[1]) };
  });
  const mean = (axis) => pts.reduce((sum, p) => sum + p[axis], 0) / pts.length;
  return { id, height, pts, walls, center: [mean(0), mean(1)], tone: toneOf(id) };
}

// one of three shades of roof, so that neighbours differ; it belongs to the building, not to its place in the list
export const toneOf = (id) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % 3;
const rgb = (c, light = 1) => `rgb(${c.map((v) => Math.round(v * light)).join(',')})`;

function building(f, b, units) {
  const lo = b.pts.map((p) => f.point(p[0], p[1], 0)), hi = b.pts.map((p) => f.point(p[0], p[1], b.height));
  if (lo.includes(null) || hi.includes(null)) return;
  b.walls.filter((w) => f.faces(w.normal, ...w.mid)).map((w) => ({ ...w, d: f.seen(...w.mid, 0)[2] })).sort((p, q) => q.d - p.d)
    .forEach((w) => f.fill([lo[w.i], lo[w.j], hi[w.j], hi[w.i]], rgb(f.pal.wall, w.lit), f.edge(0.14), 0.5));
  f.fill(hi, rgb(f.pal.roof[b.tone]), f.edge(0.3), 0.7);
  // a unit is 18 by 10 metres: from very far away it would be a speck
  if (!units || f.scale(f.seen(...b.center, b.height)[2]) < 0.15) return;
  for (let i = 0; i < units.length; i += 2) {
    const [x, y] = [units[i], units[i + 1]], z = b.height + 3;
    f.fill([f.point(x - 9, y - 5, z), f.point(x + 9, y - 5, z), f.point(x + 9, y + 5, z), f.point(x - 9, y + 5, z)], f.pal.roofUnit[i % 3 ? 0 : 1], f.edge(0.25), 0.4);
  }
}
