import { html } from '../../vendor/htm-preact.js';
import { Model } from '../parts/model.js';
import { MadeUp, Meter } from '../parts/progress-rows.js';
import { startPage, structureUrl } from '../shell.js';

const STEPS = [
  ['1. Joe Tegtmeyer films the site', 'Every few days he puts a flight over the whole site on YouTube, for everyone to see.'],
  ['2. What it shows is noted', 'The video is watched, and what stands in every bay is written down: slab, steel, floors, roof and walls.'],
  ['3. Every bay keeps its history', 'The model shows the site on any flight, and links to the video it was seen in.']
];
const listNames = (list) => list.map((s) => s.name).join(' and ');

function Home({ data, stats, look }) {
  const { flights, structures } = data, k = flights.last, date = flights.list[k].label, main = structures[0], changes = stats.changes(k);
  return html`
    <main class="home">
      <section class="hero">
        <h1>Watch Giga Texas get built, bay by bay</h1>
        <p>A 3D record of every structure on the site, ${data.illustrative ? 'to be filled' : 'filled'} from what Joe Tegtmeyer's public flyover videos show. Pick any building, any bay and any flight.</p>
        <div class="actions">
          <a class="btn large primary" href="model.html">Open the site model</a>
          <a class="btn large" href=${structureUrl(main.id)}>See the ${main.name}</a>
        </div>
      </section>

      <${Model} data=${data} label=${'3D model of the whole site on ' + date} state=${{ flight: k, bay: null, changes: true, look }}>
        <div class="caption">${date}, flight ${k + 1} of ${k + 1}. Drag to turn the view.</div>
      <//>

      <section class="part">
        <div class="title-row">
          <h2 class="grow">Latest flight: ${date}</h2>
          ${flights.list[k].video && html`<a href=${flights.list[k].video}>Watch Joe's video</a>`}
          <a href="flights.html">See every flight</a>
        </div>
        ${flights.real && data.illustrative && html`<p class="note">${data.observed ? 'The flight is real. What is marked “made up” is not: nobody has noted yet what the videos show of it.' : 'The flight is real. The changes below are not: they are made up until someone has noted what the video shows.'}</p>`}
        ${changes.length ? html`
          <div class="grid">
            ${changes.map((c) => html`<div class="card change"><h3><span class="changed-mark"></span>${c.name}</h3><p class="muted">${c.text} <${MadeUp} when=${flights.real && data.observed && c.madeUp} /></p></div>`)}
          </div>` : html`<p class="muted">${stats.silence(k)}</p>`}
      </section>

      <section class="part">
        <h2>Structures</h2>
        <div class="grid" style="--col: 240px">
          ${stats.siteRows(k).map((s) => html`
            <a class="card structure" href=${structureUrl(s.id)}>
              <h3>${s.name}</h3>
              <span class="figure head">${s.percent}</span>
              <${Meter} percent=${s.percent} />
              <span class="small muted">${s.note} <${MadeUp} when=${flights.real && data.observed && s.madeUp} /></span>
              <span class="more">Open the ${data.structure(s.id).kind.name.toLowerCase()} page</span>
            </a>`)}
        </div>
      </section>

      <section class="part">
        <h2>How it works</h2>
        ${data.illustrative && html`<p class="muted">This is how the site is meant to work. ${data.observed ? 'Not every structure has been noted from the videos yet, so some of the progress shown is illustrative.' : (flights.real ? 'The flights and videos are real, but nothing has been noted from them yet' : 'Nothing has been noted from a video yet') + ', so the progress shown is illustrative.'}</p>`}
        <div class="grid">${STEPS.map(([title, text]) => html`<div class="step"><h3>${title}</h3><p class="muted">${text}</p></div>`)}</div>
      </section>

      <section class="part about" id="about">
        <h2>About the data</h2>
        <p class="muted">The site layout is real. Buildings, roads, parking, water and the outlines of the construction areas come from OpenStreetMap.</p>
        ${flights.real && html`<p class="muted">The flights are those on <a href=${flights.channel}>Joe Tegtmeyer's channel</a> since ${flights.list[0].label}. He is not involved in this site.</p>`}
        ${data.illustrative && html`<p class="muted">${data.observed ? `The progress of ${listNames(data.structures.filter((s) => s.progress.madeUp))} is illustrative. It` : 'The progress is illustrative. It'} can differ a lot from what a video shows.</p>`}
        ${data.estimated.length > 0 && html`<p class="muted">${listNames(data.estimated)} ${data.estimated.length > 1 ? 'are' : 'is'} placed by estimate.</p>`}
      </section>
    </main>`;
}

startPage('home', Home);
