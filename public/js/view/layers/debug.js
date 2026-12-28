// Layers for working on the model itself: a grid in site coordinates, bay names, and the ids of map buildings.
// The workbench adds them; visitors never load this file.
import { contents, topLevel } from './elements.js';

const INK = { tesla: ['#7a1fa2', 'rgba(255,255,255,0.9)'], spacex: ['#f5b3ff', 'rgba(0,0,0,0.85)'] };

function text(f, words, p, size = 11) {
  const { ctx } = f, [ink, halo] = INK[f.look] || INK.tesla;
  ctx.font = `600 ${size}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.strokeText(words, p[0], p[1]);
  ctx.fillStyle = ink; ctx.fillText(words, p[0], p[1]);
  ctx.textBaseline = 'alphabetic';
}
const onScreen = (f, p) => p && p[0] > 0 && p[0] < f.W && p[1] > 0 && p[1] < f.H;

/** Lines every 100 m, or every 500 m from far away, with their x or y written on them. */
export const siteGrid = () => ({
  id: 'debug-grid', name: 'Site grid',
  overlay(f) {
    const { tx, ty, dist } = f.camera, step = dist < 2500 ? 100 : 500, reach = 14 * step, [ink] = INK[f.look] || INK.tesla;
    const x0 = Math.round(tx / step) * step, y0 = Math.round(ty / step) * step, { ctx } = f;
    ctx.save();
    ctx.globalAlpha = 0.45;
    for (let d = -reach; d <= reach; d += step) {
      for (const seg of [f.line(x0 + d, y0 - reach, x0 + d, y0 + reach), f.line(x0 - reach, y0 + d, x0 + reach, y0 + d)]) if (seg) f.segment(seg[0], seg[1], ink, 0.8);
    }
    ctx.restore();
    for (let d = -reach; d <= reach; d += step) {
      const a = f.point(x0 + d, y0, 0), b = d && f.point(x0, y0 + d, 0);
      if (onScreen(f, a)) text(f, `x ${x0 + d}`, a, 10);
      if (onScreen(f, b)) text(f, `y ${y0 + d}`, b, 10);
    }
  }
});

/** The outline of every bay on the ground, seen through what stands on it, and its name where it fits. */
export const bayNames = (dataset) => ({
  id: 'debug-bays', name: 'Bay names',
  overlay(f) {
    const [ink] = INK[f.look] || INK.tesla, { ctx } = f, names = [];
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (const s of dataset.structures) for (const bay of s.bays) {
      const ring = bay.corners.map((n) => f.point(...bay.zone.nodes[n], 0));
      if (ring.includes(null)) continue;
      f.fill(ring, null, ink, 0.6);
      const top = f.point(...bay.center, bay.zone.levels[topLevel(bay, contents(s, bay, f.flight))]);
      const room = Math.min(bay.length, bay.width) * f.scale(ring[0][2]);
      if (room > 26 && onScreen(f, top)) names.push([bay.id, top, Math.min(13, room / 3)]);
    }
    ctx.restore();
    for (const [id, p, size] of names) text(f, id, p, size);
  }
});

/** The ids to use in site.overrides.json. */
export const buildingIds = ({ site }) => ({
  id: 'debug-buildings', name: 'Building ids',
  overlay(f) {
    for (const { id, height, outline } of site.layers.buildings) {
      const xs = outline.filter((_, i) => i % 2 === 0), ys = outline.filter((_, i) => i % 2), mid = (v) => (Math.min(...v) + Math.max(...v)) / 2;
      const p = f.point(mid(xs), mid(ys), site.buildings[id]?.height ?? height);
      if (onScreen(f, p) && (Math.max(...xs) - Math.min(...xs)) * f.scale(p[2]) > 14) text(f, id, p, 10);
    }
  }
});
