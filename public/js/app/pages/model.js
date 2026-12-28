import { html, useRef, useState } from '../../vendor/htm-preact.js';
import { BayCard } from '../parts/bay-card.js';
import { Legend, modelLegend } from '../parts/legend.js';
import { Model, ZoomButtons } from '../parts/model.js';
import { MadeUp, Meter, ProgressRows } from '../parts/progress-rows.js';
import { Timeline } from '../parts/timeline.js';
import { startPage } from '../shell.js';
import { urlFor, useShown } from '../url-state.js';

function SiteModel({ data, stats, look }) {
  const [shown, change] = useShown(data), [changes, setChanges] = useState(true), [labels, setLabels] = useState([]);
  const site = useRef(), { flight, view, bay } = shown, structure = data.structure(view), date = data.flights.list[flight].label;

  const go = (id) => { if (id === view) site.current.flyTo(id); else change({ view: id, bay: null }); };
  // a click on another structure goes there first; a click on this one picks a bay
  const pick = (hit) => (hit.structure === view ? change({ bay: hit.id }) : go(hit.structure));
  // the names stand still on the page, so they are away while the camera moves
  const moved = (moving) => setLabels(moving || !site.current ? [] : site.current.labels());

  return html`
    <main class="split">
      <section class="wide" aria-label="Site model">
        <div class="row views">
          ${[{ id: 'site', name: 'Whole site' }, ...data.structures].map((v) => html`<button type="button" class="btn" aria-pressed=${String(v.id === view)} onClick=${() => go(v.id)}>${v.name}</button>`)}
          <span class="grow"></span>
          <button type="button" class="btn quiet" onClick=${() => site.current.flyTo(view)}>Reset view</button>
        </div>
        <${Model} data=${data} view=${view} own handle=${site} onPick=${pick} onMove=${moved}
          state=${{ flight, bay: bay && { structure: view, id: bay }, changes, look }}
          label=${`3D model of ${structure ? structure.name : 'the whole site'} on ${date}`}>
          ${!structure && labels.map((l) => html`<button type="button" class="btn label" style=${{ left: l.x + 'px', top: l.y + 'px' }} onClick=${() => go(l.id)}>${l.name}</button>`)}
          <${ZoomButtons} site=${site} />
          <div class="caption"><span class="for-mouse">Drag to turn. Shift and drag to slide. Scroll to zoom.</span><span class="for-touch">Drag to turn. Use two fingers to slide and zoom.</span></div>
        <//>
        <${Legend} entries=${modelLegend(data.catalog)} look=${look} />
        <${Timeline} flights=${data.flights} flight=${flight} onFlight=${(k) => change({ flight: k })} changes=${changes} onChanges=${setChanges} />
      </section>

      <aside>
        ${structure ? html`<${StructurePanel} real=${data.flights.real} stats=${stats} structure=${structure} flight=${flight} date=${date} />`
          : html`<${SitePanel} data=${data} stats=${stats} flight=${flight} date=${date} onGo=${go} />`}
        ${structure && (bay ? html`<${BayCard} data=${data} structure=${structure} bay=${bay} flight=${flight} onClose=${() => change({ bay: null })} />`
          : html`<div class="hint">Select a bay in the model to see its history.</div>`)}
        ${structure && html`<a class="tall" href=${urlFor(data, 'building.html', { id: view, flight, bay })}>Open the full ${structure.kind.name.toLowerCase()} page</a>`}
        ${data.illustrative && html`<div class="note">The site layout is real, from OpenStreetMap${data.flights.real && ', and so are the flights'}. ${data.observed ? 'The progress marked “made up” is illustrative' : 'The progress shown is illustrative'}${data.estimated.map((s) => `, and ${s.name} is placed by estimate`).join('')}.</div>`}
      </aside>
    </main>`;
}

const Title = ({ kicker, title, sub }) => html`<div><div class="kicker">${kicker}</div><h1 class="panel-title">${title}</h1><div class="muted">${sub}</div></div>`;

function StructurePanel({ real, stats, structure, flight, date }) {
  return html`
    <div class="card">
      <${Title} kicker=${structure.kind.name} title=${structure.name} sub=${html`${structure.bays.length} bays tracked, as of ${date} <${MadeUp} when=${real && structure.progress.madeUp} />`} />
      <${ProgressRows} stats=${stats} structure=${structure} flight=${flight} sparklines />
    </div>`;
}

function SitePanel({ data, stats, flight, date, onGo }) {
  const changes = stats.changes(flight);
  return html`
    <div class="card">
      <${Title} kicker="Site" title="Whole site" sub=${`${data.structures.length} structures tracked, as of ${date}`} />
      ${stats.siteRows(flight).map((s) => html`
        <button type="button" class="pick" onClick=${() => onGo(s.id)}>
          <span class="row"><span class="strong grow">${s.name}</span><span class="value head">${s.percent}</span></span>
          <${Meter} percent=${s.percent} />
          <span class="small muted">${s.note} <${MadeUp} when=${data.flights.real && s.madeUp} /></span>
        </button>`)}
    </div>
    <div class="card">
      <h2>Changed on this flight</h2>
      ${changes.map((c) => html`<button type="button" class="pick change-row" onClick=${() => onGo(c.id)}><span class="changed-mark"></span><span><span class="strong">${c.name}</span><br /><span class="muted">${c.text} <${MadeUp} when=${data.flights.real && c.madeUp} /></span></span></button>`)}
      ${!changes.length && html`<p class="muted">${stats.silence(flight)}</p>`}
    </div>`;
}

startPage('model', SiteModel);
