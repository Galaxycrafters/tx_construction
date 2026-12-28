// The ground and everything flat on it: woodland, earth, water, car parks and roads.
export const terrain = ({ site: { layers } }) => {
  const areas = (f, list, color, stroke, width) => list.forEach(({ outline }) => f.fill(flat(f, outline), color, stroke, width));
  return {
    id: 'terrain', name: 'Ground, water and roads',
    draw(f) {
      const { pal } = f, R = 14000;
      f.fill(f.polygon([[-R, -R, 0], [R, -R, 0], [R, R, 0], [-R, R, 0]]), pal.ground);
      areas(f, layers.woodland, pal.wood);
      areas(f, layers.construction, pal.earth);
      areas(f, layers.water, pal.water);
      layers.rivers.forEach((r) => way(f, r, pal.water));
      areas(f, layers.substations, pal.pad, f.edge(0.2), 0.6);
      layers.parking.forEach((p) => carPark(f, p));
      const marks = [];
      layers.roads.forEach((r) => way(f, r, r.width >= 11 ? pal.roadBig : pal.road, f.detail && r.width >= 8 ? marks : null));
      markings(f, marks);
    }
  };
};

const flat = (f, outline) => {
  const pts = [];
  for (let i = 0; i < outline.length; i += 2) pts.push([outline[i], outline[i + 1], 0]);
  return f.polygon(pts);
};

// a road or river: each stretch as wide as it is at its distance
function way(f, { width, line }, color, marks) {
  for (let i = 0; i + 3 < line.length; i += 2) {
    const seg = f.line(line[i], line[i + 1], line[i + 2], line[i + 3]);
    if (!seg) continue;
    const px = f.scale((seg[0][2] + seg[1][2]) / 2), wide = Math.max(0.7, width * px);
    if (!f.visible(seg, wide)) continue;
    f.segment(seg[0], seg[1], color, wide);
    if (marks) marks.push([seg, px, width]);
  }
}

// the line down the middle of a road, broken, from close by; a motorway has one on either side
function markings(f, marks) {
  const { ctx } = f;
  ctx.save();
  ctx.lineCap = 'butt';
  for (const [[p, q], px, width] of marks) f.faded(f.fine(px, 1.4, 2.4), () => {
    const nx = -(q[1] - p[1]), ny = q[0] - p[0], L = Math.hypot(nx, ny) || 1;
    ctx.setLineDash([3 * px, 6 * px]);
    for (const off of width >= 14 ? [-width / 6, width / 6] : [0]) f.segment([p[0] + nx / L * off * f.scale(p[2]), p[1] + ny / L * off * f.scale(p[2])], [q[0] + nx / L * off * f.scale(q[2]), q[1] + ny / L * off * f.scale(q[2])], f.pal.mark, Math.max(0.6, 0.35 * px));
  });
  ctx.restore();
}

// rows of parked cars, as dashes, once they are large enough to see
const CAR = 4.6;
function carPark(f, { angle, outline }) {
  const pts = flat(f, outline), { ctx, pal } = f;
  if (!pts || !f.visible(pts)) return;
  f.fill(pts, pal.lot);
  const a = angle * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), us = [], vs = [];
  for (let i = 0; i < outline.length; i += 2) { us.push(outline[i] * ux + outline[i + 1] * uy); vs.push(outline[i + 1] * ux - outline[i] * uy); }
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
  const at = (u, v) => f.point(u * ux - v * uy, u * uy + v * ux, 0), mid = at((u0 + u1) / 2, (v0 + v1) / 2);
  if (!mid || CAR * f.scale(mid[2]) < 1.3) return;
  ctx.save();
  ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.clip();
  ctx.lineCap = 'butt';
  for (let v = v0 + 5, n = 0; v < v1; v += n % 2 ? 12.5 : 5.4, n++) {
    const p = at(u0, v), q = at(u1, v);
    if (!p || !q || !f.visible([p, q], 20)) continue;
    const px = f.scale((p[2] + q[2]) / 2);
    ctx.setLineDash([2.1 * px, 0.65 * px]); ctx.lineDashOffset = (n * 37) % 7;
    f.segment(p, q, pal.car[n % 3], Math.max(1, CAR * px));
  }
  ctx.restore();
}
