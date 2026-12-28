// What the elements of a bay look like from close by: the thickness of steel and decks, joints, seams and panels.
// It is how such a thing is usually built, not something that was seen on a flight, just like the cranes.
// Everything here fades in while zooming (see `fine` in frame.js) and is left out when the detail is off.
// `b` is one bay in one frame, as elements.js describes it. Widths are in metres.
import { between } from '../frame.js';

/** Lines across a four-cornered face, at these shares of the way along it. `turned` draws them the other way. */
export function lines(b, [p, q, r, s], shares, { turned = false, color, width = 0.12, strength = 1, most = 2.5 }) {
  const { f } = b, thick = Math.max(0.5, Math.min(most, width * b.px));
  f.faded(strength, () => { for (const t of shares) f.segment(...(turned ? [between(p, s, t), between(q, r, t)] : [between(p, q, t), between(s, r, t)]), color, thick); });
}
/** n lines that divide a face evenly. */
export const evenly = (n) => Array.from({ length: n }, (_, i) => (i + 1) / (n + 1));

/** The corners of the bay at a height in metres that has no level of its own. */
export function ringAt(b, height) {
  const { zone } = b, span = zone.levels[zone.top] - zone.levels[0] || 1;
  return b.corners.map((c) => between(c[0], c[zone.top], height / span));
}
/** A piece of the bay's square: from u0 to u1 along the columns and v0 to v1 across them, as shares. */
export function patch([p, q, r, s], u0, v0, u1, v1) {
  const at = (u, v) => between(between(p, q, u), between(s, r, u), v);
  return [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
}

/** An upright strip around the outside, from height z0 to z1: the edge of a deck, or a parapet. */
export function rim(b, z0, z1, color, { onlySeen = false } = {}) {
  const { f, bay } = b, lo = ringAt(b, z0), hi = ringAt(b, z1);
  for (const side of bay.sides) {
    if (!side.outer || (onlySeen && !f.faces(side.normal, ...bay.center))) continue;
    f.fill([lo[side.from], lo[side.to], hi[side.to], hi[side.from]], color, f.edge(0.35), 0.5);
  }
}

// ---- the ground and the foundation ----
export function trenches(b) {
  // strip footings along the column lines
  const ring = b.ring(0), dark = b.f.edge(0.16), w = 0.09;
  b.f.faded(b.fine, () => [[0, 0, 1, w], [0, 1 - w, 1, 1], [0, w, w, 1 - w], [1 - w, w, 1, 1 - w]].forEach((v) => b.f.fill(patch(ring, ...v), dark)));
}
export function rebar(b) {
  for (const turned of [false, true]) lines(b, b.ring(0), evenly(9), { turned, color: b.f.edge(0.4), width: 0.06, strength: b.fine });
}
export function slab(b) {
  const { f, zone } = b, ring = b.ring(zone.slab), w = 0.7 / Math.min(b.bay.length, b.bay.width);
  for (const turned of [false, true]) lines(b, ring, [0.5], { turned, color: f.edge(0.2), width: 0.06, strength: b.fine });
  // each bay draws its quarter of the plate that a column will stand on
  f.faded(b.fine, () => [[0, 0], [1 - w, 0], [1 - w, 1 - w], [0, 1 - w]].forEach(([u, v]) => f.fill(patch(ring, u, v, u + w, v + w), f.edge(0.34))));
}

// ---- steel ----
/** Columns and beams as wide as they are. */
export const steelWidth = (b, metres) => Math.min(9, metres * b.px);

/** The joists between the beams, wherever no deck or roof lies on them yet. */
export function joists(b, color) {
  const { zone } = b;
  for (let l = zone.slab + 1; l <= zone.top; l++) if (!b.covered.has(l)) lines(b, b.ring(l), evenly(4), { color, width: 0.2, strength: b.fine * 0.8 });
}

// ---- decks and roofs ----
export function deckEdge(b, level, color) {
  const z = b.zone.levels[level];
  b.f.faded(b.fine, () => rim(b, z - 0.55, z, color, { onlySeen: true }));
  lines(b, b.ring(level), evenly(5), { color: b.f.edge(0.22), width: 0.08, strength: b.fine });
}

const SURFACES = {
  ribs: (b, ring) => lines(b, ring, evenly(15), { color: b.f.edge(0.2), width: 0.1, strength: b.fine }),
  sheets: (b, ring) => lines(b, ring, evenly(5), { turned: true, color: 'rgba(255,255,255,0.35)', width: 0.14, strength: b.fine }),
  boards(b, ring) {
    lines(b, ring, evenly(5), { turned: true, color: b.f.edge(0.28), width: 0.08, strength: b.fine });
    lines(b, ring, evenly(9), { color: b.f.edge(0.18), width: 0.07, strength: b.fine });
  },
  units: (b, ring) => lines(b, ring, evenly(7), { color: b.f.edge(0.14), width: 0.07, strength: b.fine })
};
export function roofSurface(b, stage) {
  const { f, zone } = b, z = zone.levels[zone.top];
  SURFACES[stage.style]?.(b, b.ring(zone.top));
  if (stage.style === 'units') f.faded(b.fine, () => rim(b, z, z + 0.9, f.pal.unit[1]));
}
/** The two fans on top of a rooftop unit. `at` gives a point on its lid, by shares. */
export function fans(b, at) {
  const { f } = b, round = Array.from({ length: 12 }, (_, i) => i * Math.PI / 6);
  f.faded(f.fine(b.px, 2.5, 4), () => [0.28, 0.72].forEach((u) => f.fill(round.map((a) => at(u + 0.17 * Math.cos(a), 0.5 + 0.32 * Math.sin(a))), f.edge(0.4))));
}

// ---- walls ----
export function wallFace(b, stage, face, width, lit = 1) {
  // from afar the shade of a wall is a little transparency; from close by the steel would show through it
  if (stage.style !== 'framing') b.f.faded(b.fine, () => { b.f.fill(face, stage.color[b.f.look], b.f.edge(0.32), 0.6); b.f.fill(face, `rgba(0,0,0,${(0.6 * (1 - lit)).toFixed(3)})`); });
  const every = (metres) => evenly(Math.max(0, Math.round(width / metres) - 1)), line = (shares, o) => lines(b, face, shares, { color: b.f.edge(0.3), strength: b.fine, ...o });
  if (stage.style === 'framing') return line(every(3), { color: stage.color[b.f.look], width: 0.16 });
  if (stage.style === 'glazed') { line(every(1.6), { color: b.f.edge(0.16), width: 0.06 }); return undefined; }
  if (stage.style === 'wrap') return line(evenly(5), { turned: true, color: 'rgba(255,255,255,0.22)', width: 0.1 });
  line(every(2.5), { width: 0.06 });
  return line(evenly(4), { turned: true, width: 0.06 });
}
/** The posts in a band of windows. */
export const mullions = (b, band, width) => lines(b, band, evenly(Math.max(0, Math.round(width / 3) - 1)), { color: b.f.pal.unit[1], width: 0.18, strength: b.fine });
