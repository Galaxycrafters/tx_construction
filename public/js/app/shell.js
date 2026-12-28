// What is around every page: header, footer, loading and errors.
import { buildStats } from '../core/stats.js';
import { loadFromSite } from '../core/dataset.js';
import { html, render, useEffect, useRef } from '../vendor/htm-preact.js';
import { setLook, useLook } from './look.js';

export const structureUrl = (id) => 'building.html?id=' + encodeURIComponent(id);

/** Starts a page. `Body` gets { data, stats, look }. `current` is its name in the menu; for a structure's page,
    a function that finds its id in the data. */
export function startPage(current, Body) {
  const root = document.getElementById('app');
  const show = (state) => render(html`<${Page} current=${current} Body=${Body} ...${state} />`, root);
  show({});
  loadFromSite().then((data) => show({ data, stats: buildStats(data) }), (error) => { console.error(error); show({ error }); });
}

function Page({ current, Body, data, stats, error }) {
  const look = useLook(), here = typeof current === 'function' ? data && current(data) : current;
  return html`
    <${Header} current=${here} data=${data} look=${look} />
    ${data ? html`<${Body} data=${data} stats=${stats} look=${look} />`
      : html`<main class="message" role="status">${error ? 'The site data could not be loaded. Please try again later.' : 'Loading the site model…'}</main>`}
    <${Footer} />`;
}

function Header({ current, data, look }) {
  const link = (id, href, name) => html`<a href=${href} aria-current=${current === id ? 'page' : null}>${name}</a>`;
  return html`
    <header class="top">
      <a class="brand" href="index.html">Giga Texas Build Tracker</a>
      <nav aria-label="Main">
        ${link('home', 'index.html', 'Home')}
        ${link('model', 'model.html', 'Site model')}
        <${Structures} current=${current} list=${data ? data.structures : []} />
        ${link('flights', 'flights.html', 'Flights')}
      </nav>
      ${data && data.illustrative && html`<div class="badge">${data.observed ? 'Partly illustrative progress data' : 'Illustrative progress data'}</div>`}
      <div class="looks" role="group" aria-label="Look">
        ${[['tesla', 'Tesla'], ['spacex', 'SpaceX']].map(([id, name]) => html`<button type="button" class="btn" aria-pressed=${String(look === id)} onClick=${() => setLook(id)}>${name}</button>`)}
      </div>
    </header>`;
}

function Structures({ current, list }) {
  const ref = useRef();
  useEffect(() => {
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current.contains(e.target)) ref.current.open = false; };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, []);
  return html`
    <details ref=${ref} class=${'menu' + (list.some((s) => s.id === current) ? ' here' : '')}>
      <summary>Structures</summary>
      <ul>${list.map((s) => html`<li><a href=${structureUrl(s.id)} aria-current=${s.id === current ? 'page' : null}>${s.name}</a></li>`)}</ul>
    </details>`;
}

const Footer = () => html`
  <footer class="bottom">An independent project. Not affiliated with or endorsed by Tesla, SpaceX or Joe Tegtmeyer, whose public videos it links to. <a href="https://www.openstreetmap.org/copyright">Map data © OpenStreetMap contributors</a>.</footer>`;
