// The share done of every metric over time. The line follows the dates, also when flights are unevenly spaced.
import { html, useLayoutEffect, useRef } from '../../vendor/htm-preact.js';

const X = [40, 980], Y = [220, 20];
const x = (share) => (X[0] + share * (X[1] - X[0])).toFixed(1), y = (share) => (Y[0] + share * (Y[1] - Y[0])).toFixed(1);

export function ProgressChart({ data, stats, structure, flight }) {
  const { flights } = data, metrics = stats.metricsOf(structure), at = (k) => x(flights.shareByDate(k)), box = useRef();
  // where the chart is wider than the screen, keep the selected flight in sight
  useLayoutEffect(() => { const el = box.current; el.scrollLeft = flights.shareByDate(flight) * (el.scrollWidth - el.clientWidth); }, [flight]);
  return html`
    <section class="card wide-card">
      <div class="row">
        <h2 class="grow">Progress over time</h2>
        <div class="legend">${metrics.map((m) => html`<span><i class="line" style=${{ background: m.color }}></i>${m.short}</span>`)}</div>
      </div>
      <div class="scroll" ref=${box}>
        <svg class="chart" viewBox="0 0 1000 250" role="img" aria-label=${`Share done by flight. On ${flights.list[flight].label}: ${stats.rows(structure, flight).map((r) => `${r.name} ${r.percent}`).join(', ')}`}>
          ${[0, 0.25, 0.5, 0.75, 1].map((v) => html`<line class="grid-line" x1=${X[0]} x2=${X[1]} y1=${y(v)} y2=${y(v)} /><text x=${X[0] - 8} y=${Number(y(v)) + 4} text-anchor="end">${v * 100}%</text>`)}
          ${flights.months.map((m) => html`<text x=${x(m.date)} y="242">${m.name}</text>`)}
          ${metrics.map((m) => html`<polyline points=${stats.series(structure, m).flatMap((v, k) => (v === null ? [] : [at(k) + ',' + y(v)])).join(' ')} style=${{ stroke: m.color }} />`)}
          <line class="now" x1=${at(flight)} x2=${at(flight)} y1="14" y2="224" />
        </svg>
      </div>
      <p class="small muted">The dashed line marks the selected flight.</p>
    </section>`;
}
