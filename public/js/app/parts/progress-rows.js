import { html } from '../../vendor/htm-preact.js';

export const Meter = ({ percent }) => html`<span class="meter"><span style=${{ width: percent }}></span></span>`;

// the course over all flights, with a dot at the one that is shown
function Sparkline({ points, flight }) {
  const x = (k) => (2 + k / Math.max(1, points.length - 1) * 116).toFixed(1), y = (v) => (25 - v * 22).toFixed(1);
  return html`
    <svg class="spark" width="96" height="28" viewBox="0 0 120 28" aria-hidden="true">
      <polyline points=${points.map((v, k) => x(k) + ',' + y(v)).join(' ')} />
      <circle cx=${x(flight)} cy=${y(points[flight])} r="3.4" />
    </svg>`;
}

export function ProgressRows({ stats, structure, flight, sparklines }) {
  const metrics = stats.metricsOf(structure);
  return stats.rows(structure, flight).map((r, i) => html`
    <div class="progress" key=${r.id}>
      <div class="row"><span class="strong grow">${r.name}</span><span class="value head">${r.percent}</span></div>
      <div class="row"><${Meter} percent=${r.percent} />${sparklines && html`<${Sparkline} points=${stats.series(structure, metrics[i])} flight=${flight} />`}</div>
      <div class="small muted">${r.delta}</div>
    </div>`);
}
