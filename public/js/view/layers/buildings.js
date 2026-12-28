// The buildings around the tracked structures. From afar they are plain blocks; from close by houses get a pitched
// roof, and halls a parapet, wall panels and solid roof units. That finish is made up: the map only has outlines
// and heights.
import { between, SUN } from '../frame.js';

export const buildings = ({ site }) => {
  const list = site.layers.buildings.map(prepare);
  return {
    id: 'buildings', name: 'Buildings on the map',
    draw(f) {
      for (const b of list) {
        const lo = b.pts.map((p) => f.point(p[0], p[1], 0)), hi = b.pts.map((p) => f.point(p[0], p[1], b.height)), px = f.scale(f.seen(...b.center, b.height)[2]);
        // give or take the length of its shadow
        if (!f.visible([...lo, ...hi], 0.7 * b.height * Math.max(0, px))) continue;
        f.cast(b.pts, b.height);
        if (lo.includes(null) || hi.includes(null)) continue;
        f.stand(...b.center, () => (b.roof && f.detail && px > 0.8 ? house(f, b, lo) : hall(f, b, lo, hi, px, site.roofUnits[b.id])));
      }
    }
  };
};

const PARAPET = 1.4, PANEL = 7;

// everything that does not depend on the camera: the walls with their outward normals, and the shape of the roof
function prepare({ id, height, outline, house: isHouse }) {
  const pts = [];
  for (let i = 0; i < outline.length; i += 2) pts.push([outline[i], outline[i + 1]]);
  const next = (i) => (i + 1) % pts.length;
  const area = pts.reduce((sum, p, i) => sum + p[0] * pts[next(i)][1] - pts[next(i)][0] * p[1], 0), out = area > 0 ? 1 : -1;
  const walls = pts.map((p, i) => {
    const q = pts[next(i)], ex = q[0] - p[0], ey = q[1] - p[1], L = Math.hypot(ex, ey) || 1, normal = [out * ey / L, -out * ex / L];
    return { i, j: next(i), length: L, normal, mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], lit: litFrom(normal) };
  });
  const mean = (axis) => pts.reduce((sum, p) => sum + p[axis], 0) / pts.length;
  return { id, height, pts, walls, center: [mean(0), mean(1)], tone: toneOf(id), roof: isHouse ? pitched(pts, walls, height) : null, inner: isHouse ? null : inset(pts, walls, PARAPET) };
}
const litFrom = (normal) => 0.7 + 0.3 * Math.max(0, normal[0] * SUN[0] + normal[1] * SUN[1]);

/**
 * A hipped roof for any outline: a ridge along the longest wall's direction, and one slope up to it from every
 * wall. The height on the map is that of the ridge.
 */
function pitched(pts, walls, height) {
  const long = walls.reduce((a, b) => (b.length > a.length ? b : a)), d = [-long.normal[1], long.normal[0]];
  const us = pts.map((p) => p[0] * d[0] + p[1] * d[1]), vs = pts.map((p) => p[1] * d[0] - p[0] * d[1]), mid = (v) => (Math.min(...v) + Math.max(...v)) / 2, span = (v) => Math.max(...v) - Math.min(...v);
  const wide = Math.min(span(us), span(vs)), half = Math.max(0, span(us) - wide) / 2, v = mid(vs), rise = Math.min(wide * 0.25, height * 0.45, 3.5);
  const foot = us.map((u) => { const t = mid(us) + Math.max(-half, Math.min(half, u - mid(us))); return [t * d[0] - v * d[1], t * d[1] + v * d[0]]; });
  return { eaves: height - rise, foot };
}

/** The outline moved inwards, or null where it is too narrow or jagged for that. */
function inset(pts, walls, by) {
  const n = pts.length, inner = pts.map((p, i) => {
    const a = walls[(i + n - 1) % n].normal, b = walls[i].normal, k = by / (1 + a[0] * b[0] + a[1] * b[1]);
    return Number.isFinite(k) && k < by * 4 ? [p[0] - (a[0] + b[0]) * k, p[1] - (a[1] + b[1]) * k] : null;
  });
  return inner.includes(null) || walls.some((w) => w.length < by * 2.5) ? null : inner;
}

// one of three shades of roof, so that neighbours differ; it belongs to the building, not to its place in the list
export const toneOf = (id) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % 3;
const rgb = (c, light = 1) => `rgb(${c.map((v) => Math.round(v * light)).join(',')})`;

function wallsOf(f, b, lo, hi, each) {
  b.walls.filter((w) => f.faces(w.normal, ...w.mid)).map((w) => ({ ...w, d: f.seen(...w.mid, 0)[2] })).sort((p, q) => q.d - p.d).forEach((w) => {
    const face = [lo[w.i], lo[w.j], hi[w.j], hi[w.i]];
    f.fill(face, rgb(f.pal.wall, w.lit), f.edge(0.14), 0.5);
    if (each) each(w, face);
  });
}

function hall(f, b, lo, hi, px, units) {
  const fine = f.fine(px, 0.7, 1.4), roof = rgb(f.pal.roof[b.tone]);
  wallsOf(f, b, lo, hi, fine && ((w, [p, q, r, s]) => f.faded(fine, () => {
    for (let i = 1, n = Math.min(80, Math.round(w.length / PANEL)); i < n; i++) f.segment(between(p, q, i / n), between(s, r, i / n), f.edge(0.16), Math.max(0.4, 0.12 * px));
    // the coping along the top, and the plinth
    f.fill([between(p, s, 0.93), between(q, r, 0.93), r, s], f.edge(0.14));
    f.fill([p, q, between(q, r, 0.08), between(p, s, 0.08)], f.edge(0.14));
  })));
  f.fill(hi, roof, f.edge(0.3), 0.7);
  if (fine && b.inner) f.faded(fine, () => f.fill(b.inner.map((p) => f.point(p[0], p[1], b.height)), rgb(f.pal.roof[b.tone], 0.965), f.edge(0.22), 0.6));
  // a unit is 18 by 10 metres: from very far away it would be a speck
  if (units && px >= 0.15) roofUnits(f, b, units, px);
}

function roofUnits(f, b, units, px) {
  const solid = f.detail && px > 0.6, list = [];
  for (let i = 0; i < units.length; i += 2) list.push({ i, x: units[i], y: units[i + 1] });
  if (solid) list.sort((p, q) => Math.hypot(q.x - f.eye[0], q.y - f.eye[1]) - Math.hypot(p.x - f.eye[0], p.y - f.eye[1]));
  for (const { i, x, y } of list) {
    const color = f.pal.roofUnit[i % 3 ? 0 : 1], corners = [[x - 9, y - 5], [x + 9, y - 5], [x + 9, y + 5], [x - 9, y + 5]];
    if (solid) f.box(corners, b.height, b.height + 3, f.pal.unit[0], color, f.edge(0.3));
    else f.fill(corners.map((p) => f.point(p[0], p[1], b.height + 3)), color, f.edge(0.25), 0.4);
  }
}

function house(f, b, lo) {
  const { eaves, foot } = b.roof, hi = b.pts.map((p) => f.point(p[0], p[1], eaves)), ridge = foot.map((p) => f.point(p[0], p[1], b.height));
  if (hi.includes(null) || ridge.includes(null)) return;
  wallsOf(f, b, lo, hi);
  // every slope, also those that face away: seen from above, the far ones show over the ridge
  b.walls.map((w) => ({ ...w, d: Math.hypot(w.mid[0] - f.eye[0], w.mid[1] - f.eye[1]) })).sort((p, q) => q.d - p.d)
    .forEach((w) => f.fill([hi[w.i], hi[w.j], ridge[w.j], ridge[w.i]], rgb(f.pal.shingle[b.tone], 0.75 + 0.4 * (w.lit - 0.7) / 0.3), f.edge(0.2), 0.5));
}
