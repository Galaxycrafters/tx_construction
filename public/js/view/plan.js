// The flat plan of a structure: every bay from above, coloured by the furthest thing built there.
// Columns run to the right and rows down, so a structure at any angle fits the page. Zones stand side by side.
import { contents } from './layers/elements.js';
import { PALETTES } from './palettes.js';

const GAP = 25;    // metres between two zones

/** Width divided by height, for the canvas to be shaped by. */
export function planShape(s) {
  const width = s.zones.reduce((w, z) => w + z.length, 0) + GAP * (s.zones.length - 1), height = Math.max(...s.zones.map((z) => z.width));
  return { width, height };
}

function layout(canvas, s) {
  const { width, height } = planShape(s), W = canvas.clientWidth, H = canvas.clientHeight, px = Math.min((W - 6) / width, (H - 6) / height);
  const y0 = (H - height * px) / 2, left = new Map();
  let x = (W - width * px) / 2;
  for (const z of s.zones) { left.set(z, x); x += (z.length + GAP) * px; }
  return { W, H, box: (bay) => ({ x: left.get(bay.zone) + bay.u * px, y: y0 + bay.v * px, w: bay.length * px, h: bay.width * px }) };
}

export function drawPlan(canvas, s, { flight, bay: selected, changes, look }) {
  const { W, H, box } = layout(canvas, s), pal = PALETTES[look] || PALETTES.tesla, dpr = Math.min(2, window.devicePixelRatio || 1), ctx = canvas.getContext('2d');
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const line = (color, width, ...pts) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); pts.forEach((p, i) => (i % 2 ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.stroke(); };
  const frame = (color, width, b, inset) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.strokeRect(b.x + inset, b.y + inset, b.w - 2 * inset - 1, b.h - 2 * inset - 1); };
  const edges = [];

  // the lines between the bays, also between white ones
  ctx.fillStyle = `rgba(${pal.line},0.22)`;
  for (const bay of s.bays) { const b = box(bay); ctx.fillRect(b.x - 1, b.y - 1, b.w + 1, b.h + 1); }
  for (const bay of s.bays) {
    const b = box(bay), inside = contents(s, bay, flight), of = (plan) => inside.filter((x) => x.part.element.plan === plan);
    const top = of('fill').pop(), steel = of('frame').pop();
    if (!s.progress.known(flight)) { ctx.clearRect(b.x, b.y, b.w - 1, b.h - 1); continue; }
    ctx.fillStyle = top ? top.stage.color[look] : pal.grass;
    ctx.fillRect(b.x, b.y, b.w - 1, b.h - 1);
    // a frame shows until something is built over it
    if (steel && (!top || top.part.element.index < steel.part.element.index)) {
      const color = steel.stage.color[look], r = b.x + b.w - 3, l = b.y + b.h - 3;
      frame(color, 1.2, b, 1.5);
      if (steel.stage.style === 'complete') line(color, 1.2, [b.x + 2, b.y + 2], [r, l], [r, b.y + 2], [b.x + 2, l]);
    }
    if (changes && s.progress.changed(bay.index, flight)) frame(pal.change, 2, b, 1);
    // a side counts once it is closed, not while it is being framed
    for (const x of of('edge')) if (x.stage.style !== 'framing') edges.push([x.stage.color[look], b, x.part.part]);
  }
  for (const [color, b, side] of edges) {
    const r = b.x + b.w - 1, l = b.y + b.h - 1;
    line(color, 3, ...{ 'row-': [[b.x, b.y - 1.5], [r, b.y - 1.5]], 'row+': [[b.x, l + 1.5], [r, l + 1.5]], 'col-': [[b.x - 1.5, b.y], [b.x - 1.5, l]], 'col+': [[r + 1.5, b.y], [r + 1.5, l]] }[side]);
  }
  const chosen = selected && selected.structure === s.id && s.bays[s.bayIndex.get(selected.id)];
  // with a line in the opposite tone inside it, so it also stands out on a bay of its own colour
  if (chosen) { frame(pal.halo, 2, box(chosen), 2); frame(pal.select, 3, box(chosen), -0.5); }
}

/** Where a bay is drawn on the plan: { x, y, w, h }. */
export const planBox = (canvas, s) => layout(canvas, s).box;

/** The name of the bay at a point of the plan, or null. */
export function pickPlan(canvas, s, x, y) {
  const { box } = layout(canvas, s);
  const hit = s.bays.find((bay) => { const b = box(bay); return x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h; });
  return hit ? hit.id : null;
}
