import { describeBay } from '../../core/bay.js';
import { html } from '../../vendor/htm-preact.js';

export function BayCard({ data, structure, bay, flight, onClose }) {
  const d = describeBay(data, structure, bay, flight), { video } = data.flights.list[flight];
  return html`
    <section class="card bay" aria-label=${d.title}>
      <div class="row"><h2 class="grow">${d.title}</h2><button type="button" class="link" onClick=${onClose}>Close</button></div>
      <p>${d.now}</p>
      ${data.flights.real && structure.progress.basis === 'illustrative' && html`<p class="small muted">Made up, not seen in Joe's video.</p>`}
      <div class="still">A still of this bay from Joe's video goes here once the footage is read</div>
      ${d.events.length > 0 && html`<dl class="dated">${d.events.map((e) => html`<div><dt>${e.date}</dt><dd>${e.text}</dd></div>`)}</dl>`}
      <a class="tall" href=${video || data.flights.channel}>${video ? 'Watch this flight on Joe\'s channel' : 'Open Joe\'s channel'}</a>
    </section>`;
}
