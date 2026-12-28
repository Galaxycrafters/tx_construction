// A crane and stacked steel wherever a stage the catalog marks as "active" is going on. They are decoration:
// they show where the work is, not where a crane was seen.
const MOST = 4, APART = 120, REACH = 62;

export const cranes = (dataset) => ({
  id: 'cranes', name: 'Cranes',
  draw(f) {
    for (const s of dataset.structures) for (const c of placesOf(s, f.flight)) f.stand(c.base[0], c.base[1], 20, () => crane(f, c, s.height + 9));
  }
});

function placesOf(s, k) {
  const out = [], parts = s.parts.map((part, p) => ({ part, p })).filter((x) => x.part.element.stages.some((g) => g.active));
  for (const bay of s.bays) for (const { part, p } of parts) {
    const value = s.progress.at(p, bay.index, k);
    if (!value || !part.element.stages[value - 1].active) continue;
    const { zone } = bay, target = bay.center;
    if (out.some((c) => Math.hypot(c.target[0] - target[0], c.target[1] - target[1]) < APART)) continue;
    // it stands in the next open bay but one, or next to the building if there is none
    const ahead = zone.bayAt(bay.col + 2, bay.row), open = ahead && !s.progress.at(p, ahead.index, k);
    out.push({ target, base: open ? ahead.center : zone.at(bay.u + bay.length / 2, bay.row < zone.rows / 2 ? -40 : zone.width + 40) });
    if (out.length === MOST) return out;
  }
  return out;
}

function crane(f, { base: [x, y], target }, hook) {
  const foot = f.point(x, y, 0), { crane: c, stack } = f.pal;
  if (!foot) return;
  const px = f.scale(foot[2]);
  const block = (cx, cy, hx, hy, z0, z1, color) => f.box([[cx - hx, cy - hy], [cx + hx, cy - hy], [cx + hx, cy + hy], [cx - hx, cy + hy]], z0, z1, color);
  block(x + 16, y + 9, 6, 1.4, 0, 1.2, stack[0]);
  block(x + 15, y + 13, 6, 1.4, 0, 1.2, stack[1]);
  block(x, y, 4.5, 3.5, 0, 3.2, c[0]);
  block(x, y, 3, 2.6, 3.2, 6.6, c[1]);
  const dx = target[0] - x, dy = target[1] - y, L = Math.hypot(dx, dy) || 1, r = Math.min(L, REACH), tx = x + dx / L * r, ty = y + dy / L * r;
  const heel = f.point(x, y, 6.4), tip = f.point(tx, ty, 60);
  f.segment(heel, tip, c[2], Math.max(1.8, 2.4 * px));
  f.segment(heel, tip, c[3], Math.max(0.9, 1.4 * px));
  f.segment(tip, f.point(tx, ty, hook), c[2], Math.max(0.6, 0.35 * px));
}
