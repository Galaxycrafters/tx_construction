// Turns a structure file (data/structures/<id>.json) into bays with corners, sides and levels.
// This is the only code that knows how a structure's shape is written down. Everything else works on the
// result, so a new way to describe a shape is added here and nowhere else.
//
// Site coordinates are metres: x to the east, y to the north. In a zone, columns run along `angle`
// (degrees counter-clockwise from east) and rows run across it, 90 degrees further on. A bay is named by its
// row letter and column number: A01 is the first row and first column.

/** The sides of a bay, in the order of its corners. "col-" faces the lower column number, and so on. */
export const SIDES = ['row-', 'col+', 'row+', 'col-'];
const STEP = { 'row-': [0, -1], 'col+': [1, 0], 'row+': [0, 1], 'col-': [-1, 0] };
const DEFAULT_SLAB = 0.6;

const rowName = (row) => (row >= 26 ? rowName(Math.floor(row / 26) - 1) : '') + String.fromCharCode(65 + (row % 26));
export const bayName = (col, row, prefix = '') => prefix + rowName(row) + String(col + 1).padStart(2, '0');

const sizes = (axis) => (Array.isArray(axis) ? axis : Array(axis.count).fill(axis.size));
const offsets = (list) => list.reduce((out, size) => [...out, out[out.length - 1] + size], [0]);

export function buildStructure(def, catalog) {
  const kind = catalog.kind(def.kind);
  const bays = [], zones = def.zones.map((z) => buildZone(z, bays));
  const bayIndex = new Map(bays.map((b, i) => [b.id, i]));
  if (bayIndex.size !== bays.length) throw new Error(`Structure "${def.id}": two bays have the same name. Give each extra zone a "prefix"`);
  const structure = {
    ...def, kind, zones, bays, bayIndex,
    floors: Math.max(...zones.map((z) => z.floors.length)),
    height: Math.max(...zones.map((z) => z.levels[z.levels.length - 1])),
    center: middle(zones.flatMap((z) => z.nodes))
  };
  structure.parts = partsOf(structure);
  structure.partIndex = new Map(structure.parts.map((p, i) => [p.key, i]));
  structure.partsOfElement = (id) => structure.parts.filter((p) => p.element.id === id);
  return structure;
}

function buildZone(z, bays) {
  const cols = sizes(z.columns), rows = sizes(z.rows), us = offsets(cols), vs = offsets(rows);
  const length = us[cols.length], width = vs[rows.length];
  const a = z.angle * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  const ox = z.center[0] - length / 2 * cos + width / 2 * sin, oy = z.center[1] - length / 2 * sin - width / 2 * cos;
  const at = (u, v) => [ox + u * cos - v * sin, oy + u * sin + v * cos];
  const nodes = us.flatMap((u) => vs.map((v) => at(u, v)));
  const node = (c, r) => c * vs.length + r;
  const slab = z.slab ?? DEFAULT_SLAB, floors = z.floors ?? [];
  // the heights things are drawn at: the ground, the slab, each floor, the top
  const levels = [0, slab, ...floors, ...(z.top ? [z.top] : [])];
  const zone = { ...z, cols: cols.length, rows: rows.length, length, width, nodes, floors, levels, slab: 1, top: levels.length - 1, at };
  const normals = { 'row-': [sin, -cos], 'col+': [cos, sin], 'row+': [-sin, cos], 'col-': [-cos, -sin] };
  zone.normals = normals;

  const omit = new Set(z.omit), name = (c, r) => bayName(c, r, z.prefix);
  const exists = (c, r) => c >= 0 && r >= 0 && c < cols.length && r < rows.length && !omit.has(name(c, r));
  const byPlace = new Map();
  for (let c = 0; c < cols.length; c++) for (let r = 0; r < rows.length; r++) {
    if (!exists(c, r)) continue;
    const corners = [node(c, r), node(c + 1, r), node(c + 1, r + 1), node(c, r + 1)];
    const bay = {
      id: name(c, r), index: bays.length, zone, col: c, row: r, corners, center: middle(corners.map((n) => nodes[n])),
      u: us[c], v: vs[r], length: cols[c], width: rows[r],
      sides: SIDES.map((id, i) => ({ id, from: i, to: (i + 1) % 4, normal: normals[id], outer: !exists(c + STEP[id][0], r + STEP[id][1]) }))
    };
    bays.push(bay);
    byPlace.set(c + ',' + r, bay);
  }
  zone.bayAt = (c, r) => byPlace.get(c + ',' + r) || null;
  return zone;
}

// What can be built in each bay: one entry per element, or one per floor or side for elements that have several.
function partsOf(structure) {
  return structure.kind.elements.flatMap((element) => {
    if (element.per === 'floor') return Array.from({ length: structure.floors }, (_, i) => ({ key: `${element.id}/${i + 1}`, element, part: String(i + 1), floor: i + 1, in: (bay) => i < bay.zone.floors.length }));
    if (element.per === 'side') return SIDES.map((id, i) => ({ key: `${element.id}/${id}`, element, part: id, side: i, in: (bay) => bay.sides[i].outer }));
    return [{ key: element.id, element, part: null, in: () => true }];
  });
}

const middle = (pts) => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
};

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** The compass name of a direction in site coordinates. */
export const compassName = ([x, y]) => COMPASS[Math.round(((Math.atan2(x, y) * 180 / Math.PI + 360) % 360) / 45) % 8];
