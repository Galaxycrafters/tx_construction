// What the colours mean, from the catalog. The model names the stages that have a "legend". The plan names
// everything it can show for a structure, so its early flights are explained too.
import { html } from '../../vendor/htm-preact.js';

export function modelLegend(catalog) {
  return catalog.elements.flatMap((e) => e.stages.filter((s) => s.legend).map((s) => ({ stage: s, name: s.legend })));
}
export function planLegend(structure) {
  return structure.kind.elements.flatMap((e) => (e.plan ? e.stages : []).map((s) => ({ stage: s, name: s.planLegend || (e.plan !== 'edge' && s.legend), edge: e.plan === 'edge' }))).filter((x) => x.name);
}

export function Legend({ entries, look, children }) {
  return html`
    <div class="legend">
      ${entries.map(({ stage, name, edge }) => {
        const color = stage.color[look], kind = stage.swatch === 'outline' ? 'outline' : edge ? 'edge' : '';
        return html`<span><i class=${kind} style=${kind === 'outline' ? { borderColor: color } : { background: color }}></i>${name}</span>`;
      })}
      <span><i class="changed"></i>Changed on this flight</span>
      ${children}
    </div>`;
}
