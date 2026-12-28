// Moving through the flights: step, play, or drag.
import { html, useEffect, useState } from '../../vendor/htm-preact.js';
import { Next, Previous } from './icons.js';

const PACE = 450, LONGEST = 18000;    // milliseconds: per flight while playing, and for all of them together
const at = (share) => ({ left: (share * 100).toFixed(2) + '%' });

export function Months({ flights }) {
  return html`<div class="months" aria-hidden="true">${flights.months.map((m) => html`<span style=${at(m.step)}>${m.name}</span>`)}</div>`;
}

export function Timeline({ flights, flight, onFlight, changes, onChanges }) {
  const { list, last } = flights, [playing, play] = useState(false);
  useEffect(() => {
    if (!playing) return undefined;
    if (flight >= last) { play(false); return undefined; }
    const timer = setTimeout(() => onFlight(flight + 1), Math.min(PACE, LONGEST / last));
    return () => clearTimeout(timer);
  }, [playing, flight]);
  const go = (k) => { play(false); onFlight(Math.max(0, Math.min(last, k))); };
  const toggle = () => { if (!playing && flight >= last) onFlight(0); play(!playing); };

  return html`
    <div class="card timeline">
      <div class="row">
        <button type="button" class="btn icon" aria-label="Previous flight" disabled=${flight === 0} onClick=${() => go(flight - 1)}><${Previous} /></button>
        <button type="button" class="btn primary play" onClick=${toggle}>${playing ? 'Pause' : 'Play'}</button>
        <button type="button" class="btn icon" aria-label="Next flight" disabled=${flight === last} onClick=${() => go(flight + 1)}><${Next} /></button>
        <div class="grow">
          <div class="date head">${list[flight].label}</div>
          <div class="small muted">Flight ${flight + 1} of ${last + 1}${list[flight].clock && `, ${list[flight].clock}`}${list[flight].video && html`. <a href=${list[flight].video}>Watch Joe's video</a>`}</div>
        </div>
        <label class="check"><input type="checkbox" checked=${changes} onChange=${(e) => onChanges(e.target.checked)} />Highlight what changed on this flight</label>
      </div>
      <label class="small muted" for="flight">Drag to move through the flights</label>
      <input id="flight" type="range" min="0" max=${last} step="1" value=${flight} aria-valuetext=${list[flight].label} onInput=${(e) => go(Number(e.target.value))} />
      <${Months} flights=${flights} />
    </div>`;
}
