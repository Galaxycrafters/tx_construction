import { html, useState } from '../../vendor/htm-preact.js';
import { MadeUp } from '../parts/progress-rows.js';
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
        <p class="muted lead">${!flights.real ? 'Every flight in the record, with what changed on it. The dates are illustrative until the real flights are in.'
          : html`Joe Tegtmeyer's flights over the site since ${flights.list[0].label}${data.illustrative ? ', with his video of each' : ', with what his videos show of the tracked structures'}. Each row links to the video and to the model on that date.`}</p>
        ${flights.real && data.illustrative && html`<p class="note">${data.observed ? 'The flights and videos are real. Changes marked “made up” are not, and can differ a lot from what a video shows.' : 'The flights and videos are real. What changed in the model is not: it is made up until someone has noted what a video shows, and can differ a lot from it.'}</p>`}
      </div>
      <${Activity} data=${data} stats=${stats} />
      <div class="card table-card">
        <table>
          <thead><tr><th scope="col">Date</th><th scope="col">Flight</th><th scope="col">${flights.real && data.illustrative ? 'Joe\'s video' : 'What changed'}</th><th scope="col">Open</th></tr></thead>
          <tbody>${newest.map((f) => html`<${Row} key=${f.id} data=${data} flight=${f} changes=${stats.changes(f.index)} silence=${stats.silence(f.index)} />`)}</tbody>
        </table>
      </div>
      <div class="row more">
        ${shown <= flights.last && html`<button type="button" class="btn large" onClick=${() => show(shown + MORE)}>Show older flights</button>`}
        <span class="muted" role="status">Showing ${newest.length} of ${flights.last + 1} flights, newest first.</span>
      </div>
    </main>`;
}

function Row({ data, flight, changes, silence }) {
  const { index, label, video, title, clock } = flight, open = (view) => urlFor(data, 'model.html', { flight: index, view });
  return html`
    <tr>
      <th scope="row">${label}</th>
      <td class="muted">Flight ${index + 1}${clock && html`<div class="small">${clock}</div>`}</td>
      <td>${title && html`<div class="video-title">${video ? html`<a href=${video}>${title}</a>` : title}</div>`}${data.flights.real && changes.length > 0 && html`<div class="small muted">In the model:</div>`}${changes.length ? changes.map((c) => html`<div class="change-line"><a href=${open(c.id)}>${c.name}</a> <span class="muted">${c.text}</span> <${MadeUp} when=${data.flights.real && c.madeUp} /></div>`)
        : html`<span class="muted">${silence}</span>`}</td>
      <td><a href=${open()} aria-label=${`Site model on ${label}`}>Site model</a>${video && html`<a href=${video} aria-label=${`Joe's video of ${label}`}>Joe's video</a>`}</td>
    </tr>`;
}

// how many bays changed on each flight
function Activity({ data, stats }) {
  const { flights } = data, moved = flights.list.map((_, k) => stats.moved(k)), peak = Math.max(1, ...moved), busiest = moved.indexOf(peak);
  const summary = busiest < 0 ? 'Nothing has changed yet.' : `The busiest flight was ${flights.list[busiest].label}, with ${peak} bays changed.`;
  return html`
    <section class="card wide-card">
      <h2>Bays changed per flight${flights.real && data.illustrative && (data.observed ? ' (partly made up)' : ' (made up)')}</h2>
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
