// How each element of a bay is drawn. The catalog names the drawer in an element's "draw" field. An element
// without one gets `plain`, so something new in the catalog shows up before it has a drawer of its own.
//
// A drawer can have:
//   flat(b, stage, part)    draws on the ground, straight away
//   stand(b, stage, part)   draws what stands up, from the inside out
//   face(b, stage, part)    draws on the outer sides, after everything inside
//   level(zone, stage, part)  the level its top is at, or null if it does not matter for the bay's top
//   casts                   throws a shadow
// `b` is one bay in one frame: { f, bay, zone, ring(level), corners, px, thin }. ring() gives the bay's four
// corners on screen at a level; corners[i][level] is one of them; px is pixels per metre; thin a line width.
import { SUN } from '../frame.js';

const colorOf = (b, stage) => stage.color[b.f.look];
const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

const surface = {
  flat(b, stage) {
    const { f } = b, slab = stage.style === 'slab';
    f.fill(b.ring(slab ? b.zone.slab : 0), colorOf(b, stage), f.edge(slab ? 0.16 : 0.07), 0.5);
    if (stage.style === 'mesh') {
      const [p, q, r, s] = b.ring(0);
      f.segment(mix(p, q, 0.5), mix(s, r, 0.5), f.edge(0.4), 0.7);
      f.segment(mix(p, s, 0.5), mix(q, r, 0.5), f.edge(0.4), 0.7);
    }
  },
  level: (zone, stage) => (stage.style === 'slab' ? zone.slab : 0)
};

const frame = {
  stand(b, stage) {
    const { f, zone } = b, steel = colorOf(b, stage);
    b.corners.forEach((c) => f.segment(c[zone.slab], c[zone.top], steel, b.thin));
    if (stage.style === 'complete') for (let l = zone.slab + 1; l <= zone.top; l++) f.fill(b.ring(l), null, steel, b.thin * 0.85);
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
  stand: (b, stage, part) => b.f.fill(b.ring(b.zone.slab + part.floor), colorOf(b, stage), stage.edge[b.f.look], 0.6),
  level: (zone, stage, part) => zone.slab + part.floor,
  casts: true
};

const roof = {
  stand(b, stage) {
    const { f, bay, zone, px } = b;
    f.fill(b.ring(zone.top), colorOf(b, stage), f.edge(0.26), 0.7);
    if (stage.style !== 'units' || (bay.col * 7 + bay.row * 13) % 9 || px <= 1.2) return;
    const u = [0.32, 0.68].map((t) => bay.u + t * bay.length), v = [0.36, 0.6].map((t) => bay.v + t * bay.width), h = zone.levels[zone.top];
    f.box([zone.at(u[0], v[0]), zone.at(u[1], v[0]), zone.at(u[1], v[1]), zone.at(u[0], v[1])], h, h + 2.6, f.pal.unit[0], f.pal.unit[1], f.edge(0.3));
  },
  level: (zone) => zone.top,
  casts: true
};

const wall = {
  face(b, stage, part) {
    const { f, bay, zone } = b, side = bay.sides[part.side];
    if (!f.faces(side.normal, ...bay.center)) return;
    const p = b.corners[side.from], q = b.corners[side.to], face = [p[zone.slab], q[zone.slab], q[zone.top], p[zone.top]];
    const across = (t) => [mix(face[0], face[3], t), mix(face[1], face[2], t)];
    if (stage.style === 'framing') {
      f.fill(face, null, colorOf(b, stage), b.thin);
      [0.33, 0.66].forEach((t) => f.segment(...across(t), colorOf(b, stage), b.thin * 0.8));
      return;
    }
    f.ctx.globalAlpha = 0.8 + 0.2 * Math.max(0, side.normal[0] * SUN[0] + side.normal[1] * SUN[1]);
    f.fill(face, colorOf(b, stage), f.edge(0.32), 0.6);
    f.ctx.globalAlpha = 1;
    if (stage.style === 'glazed' && b.px > 1) f.fill([...across(0.62), ...across(0.74).reverse()], f.pal.glass);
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
