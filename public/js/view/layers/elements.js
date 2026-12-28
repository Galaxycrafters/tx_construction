// How each element of a bay is drawn. The catalog names the drawer in an element's "draw" field. An element
// without one gets `plain`, so something new in the catalog shows up before it has a drawer of its own.
//
// A drawer can have:
//   flat(b, stage, part)    draws on the ground, straight away
//   stand(b, stage, part)   draws what stands up, from the inside out
//   face(b, stage, part)    draws on the outer sides, after everything inside
//   level(zone, stage, part)  the level its top is at, or null if it does not matter for the bay's top
//   casts                   throws a shadow
// `b` is one bay in one frame: { f, bay, zone, ring(level), corners, px, thin, fine, covered, hidden }. ring() gives the
// bay's four corners on screen at a level; corners[i][level] is one of them; px is pixels per metre; thin a line
// width. fine runs from 0 to 1: how much of the detail in fine.js to add. covered has the levels that carry a deck
// or a roof, and hidden says for each corner whether roofs hide the column there.
import { SUN } from '../frame.js';
import * as fine from './fine.js';

const colorOf = (b, stage) => stage.color[b.f.look];
// null when either point is behind the camera, and then nothing is drawn there
const mix = (p, q, t) => p && q && [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];

const surface = {
  flat(b, stage) {
    const { f } = b, slab = stage.style === 'slab';
    f.fill(b.ring(slab ? b.zone.slab : 0), colorOf(b, stage), f.edge(slab ? 0.16 : 0.07), 0.5);
    if (stage.style === 'mesh') {
      const [p, q, r, s] = b.ring(0);
      f.segment(mix(p, q, 0.5), mix(s, r, 0.5), f.edge(0.4), 0.7);
      f.segment(mix(p, s, 0.5), mix(q, r, 0.5), f.edge(0.4), 0.7);
    }
    if (b.fine) ({ trench: fine.trenches, mesh: fine.rebar, slab: fine.slab })[stage.style]?.(b);
  },
  level: (zone, stage) => (stage.style === 'slab' ? zone.slab : 0)
};

const frame = {
  stand(b, stage) {
    const { f, zone } = b, steel = colorOf(b, stage), column = Math.max(b.thin, b.fine * fine.steelWidth(b, 0.7)), beam = Math.max(b.thin * 0.85, b.fine * fine.steelWidth(b, 0.5));
    f.ctx.lineCap = b.fine ? 'butt' : 'round';
    b.corners.forEach((c, i) => f.faded(b.hidden[i] ? 1 - b.fine : 1, () => f.segment(c[zone.slab], c[zone.top], steel, column)));
    f.ctx.lineCap = 'round';
    if (stage.style !== 'complete') return;
    // from close by, a roof hides the beams under it instead of being crossed by them
    for (let l = zone.slab + 1; l <= zone.top; l++) f.faded(b.covered.has(l) ? 1 - b.fine : 1, () => f.fill(b.ring(l), null, steel, beam));
    if (b.fine) fine.joists(b, steel);
  },
  // bracing on some of the outer sides
  face(b, stage) {
    const { bay, zone, f } = b;
    if (stage.style !== 'complete' || (bay.col + bay.row) % 3 || b.px <= 0.9) return;
    for (const side of bay.sides) if (side.outer && f.faces(side.normal, ...bay.center)) {
      const p = b.corners[side.from], q = b.corners[side.to];
      f.segment(p[zone.slab], q[zone.top], colorOf(b, stage), b.thin * 0.8);
      f.segment(q[zone.slab], p[zone.top], colorOf(b, stage), b.thin * 0.8);
    }
  },
  level: (zone) => zone.top
};

const deck = {
  stand(b, stage, part) {
    const level = b.zone.slab + part.floor;
    b.f.fill(b.ring(level), colorOf(b, stage), stage.edge[b.f.look], 0.6);
    if (b.fine) fine.deckEdge(b, level, stage.edge[b.f.look]);
  },
  level: (zone, stage, part) => zone.slab + part.floor,
  casts: true
};

const roof = {
  stand(b, stage) {
    const { f, bay, zone, px } = b;
    f.fill(b.ring(zone.top), colorOf(b, stage), f.edge(0.26), 0.7);
    if (b.fine) fine.roofSurface(b, stage);
    if (stage.style !== 'units' || (bay.col * 7 + bay.row * 13) % 9 || px <= 1.2) return;
    const u = [0.32, 0.68].map((t) => bay.u + t * bay.length), v = [0.36, 0.6].map((t) => bay.v + t * bay.width), h = zone.levels[zone.top];
    f.box([zone.at(u[0], v[0]), zone.at(u[1], v[0]), zone.at(u[1], v[1]), zone.at(u[0], v[1])], h, h + 2.6, f.pal.unit[0], f.pal.unit[1], f.edge(0.3));
    if (b.fine) fine.fans(b, (s, t) => { const [x, y] = zone.at(u[0] + s * (u[1] - u[0]), v[0] + t * (v[1] - v[0])); return f.point(x, y, h + 2.6); });
  },
  level: (zone) => zone.top,
  casts: true
};

const wall = {
  face(b, stage, part) {
    const { f, bay, zone } = b, side = bay.sides[part.side];
    if (!f.faces(side.normal, ...bay.center)) return;
    const p = b.corners[side.from], q = b.corners[side.to], face = [p[zone.slab], q[zone.slab], q[zone.top], p[zone.top]];
    const width = side.id.startsWith('row') ? bay.length : bay.width, across = (t) => [mix(face[0], face[3], t), mix(face[1], face[2], t)];
    if (stage.style === 'framing') {
      f.fill(face, null, colorOf(b, stage), b.thin);
      [0.33, 0.66].forEach((t) => f.segment(...across(t), colorOf(b, stage), b.thin * 0.8));
      if (b.fine) fine.wallFace(b, stage, face, width);
      return;
    }
    const lit = 0.8 + 0.2 * Math.max(0, side.normal[0] * SUN[0] + side.normal[1] * SUN[1]);
    f.faded(lit, () => f.fill(face, colorOf(b, stage), f.edge(0.32), 0.6));
    if (b.fine) fine.wallFace(b, stage, face, width, lit);
    if (stage.style !== 'glazed' || b.px <= 1) return;
    const band = [...across(0.62), ...across(0.74).reverse()];
    f.fill(band, f.pal.glass);
    if (b.fine) fine.mullions(b, band, width);
  },
  level: () => null
};

const plain = {
  stand: (b, stage) => b.f.fill(b.ring(b.zone.top), colorOf(b, stage), b.f.edge(0.26), 0.7),
  level: (zone) => zone.top
};

const DRAWERS = { surface, frame, deck, roof, wall, plain };
export const drawerOf = (element) => DRAWERS[element.draw] || plain;

/** What stands in a bay on a flight, from the ground up: [{ part, stage, drawer }]. */
export const contents = (structure, bay, k) => structure.parts.flatMap((part, p) => {
  const value = part.in(bay) && structure.progress.at(p, bay.index, k);
  return value ? [{ part, stage: part.element.stages[value - 1], drawer: drawerOf(part.element) }] : [];
});

/** The level of the highest thing in a bay: where a click lands and a highlight goes. */
export const topLevel = (bay, inside) => inside.reduce((top, x) => x.drawer.level(bay.zone, x.stage, x.part) ?? top, 0);
