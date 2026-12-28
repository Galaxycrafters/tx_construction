import { describeBay } from '../../core/bay.js';
import { compassName } from '../../model/structure.js';
import { html, useLayoutEffect, useRef } from '../../vendor/htm-preact.js';
import { drawPlan, pickPlan, planShape } from '../../view/plan.js';
import { Legend, planLegend } from './legend.js';

const BAY = [19, 64], TALLEST = 440;    // pixels: the narrowest and widest a bay may get, and the height of the plan
const end = (zone, side) => { const name = compassName(zone.normals[side]); return `${name[0].toUpperCase()}${name.slice(1)} end`; };

export function BayPlan({ data, structure, bay, flight, changes, look, onPick }) {
  const canvas = useRef(), draw = useRef(), { width, height } = planShape(structure);
  draw.current = () => drawPlan(canvas.current, structure, { flight, bay: bay && { structure: structure.id, id: bay }, changes, look });
  useLayoutEffect(() => draw.current());
  useLayoutEffect(() => { const o = new ResizeObserver(() => draw.current()); o.observe(canvas.current); return () => o.disconnect(); }, []);

  const click = (e) => { const hit = pickPlan(canvas.current, structure, e.offsetX, e.offsetY); if (hit) onPick(hit); };
  const key = (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const from = structure.bays[structure.bayIndex.get(bay)], to = from ? from.zone.bayAt(from.col + step[0], from.row + step[1]) : structure.bays[0];
    if (to) onPick(to.id);
  };

  const longest = Math.max(...structure.bays.map((b) => b.length)), shortest = Math.min(...structure.bays.map((b) => b.length));
  const size = { minWidth: width / shortest * BAY[0] + 'px', maxWidth: Math.min(TALLEST * width / height, width / longest * BAY[1]) + 'px' };
  const first = structure.zones[0], last = structure.zones[structure.zones.length - 1], d = bay && describeBay(data, structure, bay, flight);
  return html`
    <section class="card wide-card">
      <h2>Bay plan</h2>
      <p class="muted">Every bay seen from above, coloured by the furthest thing built there. Click one to select it, or use the arrow keys.</p>
      <div class="scroll">
        <div class="plan" style=${size}>
          <canvas ref=${canvas} tabindex="0" role="application" aria-label=${`Plan of all ${structure.bays.length} bays. Arrow keys select a bay.`} style=${{ aspectRatio: `${width} / ${height}` }} onClick=${click} onKeyDown=${key}></canvas>
          <div class="ends small muted"><span>${end(first, 'col-')}</span><span>${end(last, 'col+')}</span></div>
        </div>
      </div>
      <p class="small" aria-live="polite">${d ? html`<span class="strong">Bay ${d.id}.</span> ${d.now}` : html`<span class="muted">No bay selected.</span>`}</p>
      <${Legend} entries=${planLegend(structure)} look=${look} />
    </section>`;
}
