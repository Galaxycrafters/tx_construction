import { html } from '../../vendor/htm-preact.js';
import { Model } from '../parts/model.js';
import { startPage, structureUrl } from '../shell.js';

const STEPS = [
  ['1. Joe flies the site', 'Every few days Joe films the whole site from the air and talks through what changed.'],
  ['2. Each bay is read', 'Stills from the flight are matched to the model, and an AI reads what is built in every bay: slab, steel, floors, roof and walls.'],
  ['3. Joe checks the changes', 'Only the changes go to Joe for a quick review. Once accepted, the model updates and every bay keeps its history.']
];
const listNames = (list) => list.map((s) => s.name).join(' and ');

function Home({ data, stats, look }) {
  const { flights, structures } = data, k = flights.last, date = flights.list[k].label, main = structures[0], changes = stats.changes(k);
  return html`
    <main class="home">
      <section class="hero">
        <h1>Watch Giga Texas get built, bay by bay</h1>
        <p>A 3D record of every structure on the site, ${data.illustrative ? 'made to be updated' : 'updated'} from Joe Tegtmeyer's flyover videos. Pick any building, any bay and any flight.</p>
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
        ${flights.real && data.illustrative && html`<p class="note">The flight is real. The changes below are not: they are made up until the footage is read.</p>`}
        ${changes.length ? html`
          <div class="grid">
            ${changes.map((c) => html`<div class="card change"><h3><span class="changed-mark"></span>${c.name}</h3><p class="muted">${c.text}</p></div>`)}
          </div>` : html`<p class="muted">Nothing changed between this flight and the one before.</p>`}
      </section>

      <section class="part">
        <h2>Structures</h2>
        <div class="grid" style="--col: 240px">
          ${stats.siteRows(k).map((s) => html`
            <a class="card structure" href=${structureUrl(s.id)}>
              <h3>${s.name}</h3>
              <span class="figure head">${s.percent}</span>
              <span class="meter"><span style=${{ width: s.percent }}></span></span>
              <span class="small muted">${s.note}</span>
              <span class="more">Open the ${data.structure(s.id).kind.name.toLowerCase()} page</span>
            </a>`)}
        </div>
      </section>

      <section class="part">
        <h2>How it works</h2>
        ${data.illustrative && html`<p class="muted">${flights.real ? 'This is how the site is meant to work. The flights and videos are Joe\'s, but nothing is read from them yet: the progress shown is illustrative.' : 'This is how the site is meant to work. The footage is not connected yet, so the progress shown is illustrative.'}</p>`}
        <div class="grid">${STEPS.map(([title, text]) => html`<div class="step"><h3>${title}</h3><p class="muted">${text}</p></div>`)}</div>
      </section>

      <section class="part about" id="about">
        <h2>About the data</h2>
        <p class="muted">The site layout is real. Buildings, roads, parking, water and the outlines of the construction areas come from OpenStreetMap.</p>
        ${flights.real && html`<p class="muted">The flights are those on <a href=${flights.channel}>Joe Tegtmeyer's channel</a> since ${flights.list[0].label}.</p>`}
        ${data.illustrative && html`<p class="muted">The progress is illustrative and not read from footage. It can differ a lot from what a video shows.</p>`}
        ${data.estimated.length > 0 && html`<p class="muted">${listNames(data.estimated)} ${data.estimated.length > 1 ? 'are' : 'is'} placed by estimate.</p>`}
      </section>
    </main>`;
}

startPage('home', Home);
