// The page of one tracked structure, whichever it is: building.html?id=<structure>
import { html, useEffect, useRef, useState } from '../../vendor/htm-preact.js';
import { BayCard } from '../parts/bay-card.js';
import { BayPlan } from '../parts/bay-plan.js';
import { ProgressChart } from '../parts/chart.js';
import { Model, ZoomButtons } from '../parts/model.js';
import { MadeUp, ProgressRows } from '../parts/progress-rows.js';
import { Timeline } from '../parts/timeline.js';
import { startPage, structureUrl } from '../shell.js';
import { param, urlFor, useShown } from '../url-state.js';

const RECENT = 6;
const idOf = (data) => param('id') || data.structures[0].id;

function Building({ data, stats, look }) {
  const structure = data.structure(idOf(data));
  return structure ? html`<${Structure} data=${data} stats=${stats} look=${look} structure=${structure} />` : html`
    <main class="message">
      <p>There is no structure with this name. These are tracked:</p>
      <p>${data.structures.map((s) => html`<a class="tall" href=${structureUrl(s.id)}>${s.name}</a> `)}</p>
    </main>`;
}

function Structure({ data, stats, look, structure }) {
  const [{ flight, bay }, change] = useShown(data, structure.id), [changes, setChanges] = useState(true), site = useRef();
  const { flights } = data, date = flights.list[flight].label, pick = (id) => change({ bay: id });
  useEffect(() => { document.title = `${structure.name} · Giga Texas Build Tracker`; }, [structure]);

  return html`
    <main class="structure-page">
      <div class="intro">
        <div class="small muted"><a href=${urlFor(data, 'model.html', { view: structure.id, flight, bay })}>Site model</a> / ${structure.area || structure.kind.name}</div>
        <div class="title-row">
          <h1>${structure.name}</h1>
          <dl class="facts">${factsOf(structure).map(([fact, note]) => html`<div><dt class="head">${fact}</dt><dd class="small muted">${note}</dd></div>`)}</dl>
        </div>
      </div>

      <div class="split">
        <section class="wide" aria-label="Model">
          <${Model} data=${data} view=${structure.id} handle=${site} onPick=${(hit) => { if (hit.structure === structure.id) pick(hit.id); }}
            state=${{ flight, bay: bay && { structure: structure.id, id: bay }, changes, look }} label=${`3D model of ${structure.name} on ${date}`}>
            <${ZoomButtons} site=${site} />
            <div class="caption"><span class="for-mouse">Drag to turn. Shift and drag to slide. Click a bay for its history.</span><span class="for-touch">Drag to turn. Tap a bay for its history.</span></div>
          <//>
          <${Timeline} flights=${flights} flight=${flight} onFlight=${(k) => change({ flight: k })} changes=${changes} onChanges=${setChanges} />
        </section>
        <aside>
          <div class="card"><h2>Progress on ${date} <${MadeUp} when=${flights.real && structure.progress.madeUp} /></h2><${ProgressRows} stats=${stats} structure=${structure} flight=${flight} /></div>
          ${bay ? html`<${BayCard} data=${data} structure=${structure} bay=${bay} flight=${flight} onClose=${() => change({ bay: null })} />`
            : html`<div class="hint">Select a bay in the model or on the plan to see its history.</div>`}
        </aside>
      </div>

      <${ProgressChart} data=${data} stats=${stats} structure=${structure} flight=${flight} />
      <${BayPlan} data=${data} structure=${structure} bay=${bay} flight=${flight} changes=${changes} look=${look} onPick=${pick} />

      <div class="pair">
        <${Dated} title="Milestones" rows=${stats.milestones(structure).map((m) => [m.date, m.text])} />
        <${Dated} title="Recent flights" rows=${recentFlights(stats, flights, structure, flight)} note=${flights.real && structure.progress.madeUp && 'The flights are real. What changed on them is made up.'}><a class="tall" href="flights.html">See every flight</a><//>
      </div>
    </main>`;
}

function factsOf({ zones, bays, floors, placement, height, kind }) {
  const area = Math.round(bays.reduce((sum, b) => sum + b.length * b.width, 0)), sizes = new Set(bays.flatMap((b) => [b.length, b.width]));
  const has = (id) => kind.elements.some((e) => e.id === id);
  return [
    [zones.length === 1 && !zones[0].omit ? `${Math.round(zones[0].length)} by ${Math.round(zones[0].width)} m` : `${area.toLocaleString('en-GB')} m²`, placement === 'mapped' ? 'Footprint, from the mapped site outline' : 'Footprint, placed by estimate'],
    [`${bays.length} bays`, sizes.size === 1 ? `Tracked on a ${[...sizes][0]} m grid` : 'Tracked one by one'],
    ...(has('roof') ? [[floors ? `${floors} ${floors === 1 ? 'floor' : 'floors'} and a roof` : `One hall, ${height} m high`, 'Levels drawn in the model']] : [])
  ];
}

function recentFlights(stats, flights, structure, flight) {
  const rows = [];
  for (let k = flight; k >= 0 && rows.length < RECENT; k--) rows.push([flights.list[k].label, !structure.progress.known(k) ? 'Not recorded yet' : k === structure.progress.from ? 'The first flight in this record' : stats.changeText(structure, k) || (structure.progress.looked(k) ? 'No change' : 'Nobody has noted yet what this flight shows')]);
  return rows;
}

const Dated = ({ title, rows, note, children }) => html`
  <section class="card dated-card">
    <h2>${title}</h2>
    ${note && html`<p class="small muted">${note}</p>`}
    <dl class="dated">${rows.map(([date, text]) => html`<div><dt>${date}</dt><dd>${text}</dd></div>`)}</dl>
    ${children}
  </section>`;

startPage(idOf, Building);
