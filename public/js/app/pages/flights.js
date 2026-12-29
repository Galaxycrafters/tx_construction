import { html, useState } from '../../vendor/htm-preact.js';
import { Months } from '../parts/timeline.js';
import { startPage } from '../shell.js';
import { urlFor } from '../url-state.js';

const MORE = 10;

function Flights({ data, stats }) {
  const { flights } = data, [shown, show] = useState(MORE);
  const newest = [...flights.list].reverse().slice(0, shown);
  return html`
    <main class="flights">
      <div class="intro">
        <h1>Flights</h1>
        <p class="muted lead">${flights.basis === 'illustrative' ? 'Every flight in the record, with what changed on it. The dates are illustrative until Joe\'s real flights are connected.'
          : 'Every flight Joe has filmed, with what the model picked up from it. Each row links to the video and to the model on that date.'}</p>
      </div>
      <${Activity} data=${data} stats=${stats} />
      <div class="card table-card">
        <table>
          <thead><tr><th scope="col">Date</th><th scope="col">Flight</th><th scope="col">What changed</th><th scope="col">Open</th></tr></thead>
          <tbody>${newest.map((f) => html`<${Row} key=${f.id} data=${data} flight=${f} changes=${stats.changes(f.index)} />`)}</tbody>
        </table>
      </div>
      <div class="row more">
        ${shown <= flights.last && html`<button type="button" class="btn large" onClick=${() => show(shown + MORE)}>Show older flights</button>`}
        <span class="muted" role="status">Showing ${newest.length} of ${flights.last + 1} flights, newest first.</span>
      </div>
    </main>`;
}

function Row({ data, flight, changes }) {
  const { index, label, video } = flight, open = (view) => urlFor(data, 'model.html', { flight: index, view });
  return html`
    <tr>
      <th scope="row">${label}</th>
      <td class="muted">Flight ${index + 1}</td>
      <td>${changes.length ? changes.map((c) => html`<div><a class="strong" href=${open(c.id)}>${c.name}</a> <span class="muted">${c.text}</span></div>`)
        : html`<span class="muted">${index ? 'No change picked up' : 'The first flight: what already stood there'}</span>`}</td>
      <td><a href=${open()} aria-label=${`Site model on ${label}`}>Site model</a>${video && html`<a href=${video} aria-label=${`Joe's video of ${label}`}>Joe's video</a>`}</td>
    </tr>`;
}

// how many bays changed on each flight
function Activity({ data, stats }) {
  const { flights } = data, moved = flights.list.map((_, k) => stats.moved(k)), peak = Math.max(1, ...moved), busiest = moved.indexOf(peak);
  const summary = busiest < 0 ? 'Nothing has changed yet.' : `The busiest flight was ${flights.list[busiest].label}, with ${peak} bays changed.`;
  return html`
    <section class="card wide-card">
      <h2>Bays changed per flight</h2>
      <div>
        <div class="bars" role="img" aria-label=${`Bays changed on each of the ${flights.last + 1} flights. ${summary}`}>
          ${moved.map((n, k) => html`<a href=${urlFor(data, 'model.html', { flight: k })} tabindex="-1" title=${`${flights.list[k].label}: ${n} ${n === 1 ? 'bay' : 'bays'} changed`}><span style=${{ height: Math.max(2, Math.round(n / peak * 100)) + '%' }}></span></a>`)}
        </div>
        <${Months} flights=${flights} />
      </div>
      <p class="small muted">${summary}</p>
    </section>`;
}

startPage('flights', Flights);
