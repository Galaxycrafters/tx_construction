// Clicks through the pages in a real browser, the way a visitor would.
//   npm run test:pages        (needs npx playwright install --with-deps chromium)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';
import { buildFlights } from '../public/js/core/flights.js';
import { buildCatalog } from '../public/js/model/catalog.js';
import { buildStructure } from '../public/js/model/structure.js';
import { readDesign as readData, serveDesign } from '../tools/design-data.mjs';
import { routes } from '../tools/record.mjs';
import { remap } from '../tools/remap-bays.mjs';
import { serve } from '../tools/serve.mjs';

// the flights the site has today
const real = JSON.parse(await readFile(new URL('../public/data/flights.json', import.meta.url), 'utf8')), newest = real.flights.at(-1);
let server, browser;
// the visits do not depend on each other, so a few run at the same time
describe('the pages', { concurrency: 4 }, () => {
before(async () => { [server, browser] = await Promise.all([serve(), chromium.launch()]); });
after(async () => { await browser.close(); server.close(); });

/** Opens a page of the site, runs the steps, and fails on any error the page reports. */
const visit = (name, path, steps, { today, ...options } = {}) => it(name, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', ...options }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  // today's flights and progress for the tests that ask for them; otherwise the design's, which do not change
  if (!today) await serveDesign(page);
  try {
    await page.goto(server.url + path);
    await page.waitForSelector('main:not(.message)');
    // the names on the model are drawn again when their font arrives
    await page.evaluate(() => document.fonts.ready.then(() => new Promise(requestAnimationFrame)));
    await steps(page);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});
/** Waits until the part of the address after the ? is this. */
async function address(page, expected) {
  const ok = (q) => (expected instanceof RegExp ? expected.test(q) : q === expected), now = () => new URL(page.url()).search;
  for (let i = 0; i < 40 && !ok(now()); i++) await page.waitForTimeout(25);
  assert.ok(ok(now()), `the address has "${now()}", not ${expected}`);
}
const picture = (page) => page.evaluate(() => document.querySelector('.model canvas').toDataURL());
const heading = (page, text) => page.getByRole('heading', { name: text, exact: true }).waitFor();
/** Presses, moves and lets go on the model. */
async function drag(page, [dx, dy]) {
  const box = await page.locator('.model canvas').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(60);
}

visit('the look is remembered', 'index.html', async (page) => {
  await page.getByRole('button', { name: 'SpaceX' }).click();
  await page.goto(server.url + 'model.html');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'spacex');
});

visit('the model page goes from the site to a structure to a bay', 'model.html', async (page) => {
  await heading(page, 'Whole site');
  await page.locator('.model .label', { hasText: 'Chip fab' }).click();
  await heading(page, 'Chip fab');
  await address(page, '?view=chipfab');
  await page.locator('.model canvas').click({ position: { x: 510, y: 262 } });
  await page.getByRole('heading', { name: /^Chip fab, bay [A-F]\d\d$/ }).waitFor();
  await address(page, /^\?view=chipfab&bay=[A-F]\d\d$/);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByText('Select a bay in the model').waitFor();
  await address(page, '?view=chipfab');
});

visit('a link brings back the flight, view and bay', 'model.html?flight=2026-08-19&view=optimus&bay=B03', async (page) => {
  await heading(page, 'Optimus factory, bay B03');
  await page.getByText('Flight 21 of 38').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Open the full building page' }).getAttribute('href'), 'building.html?id=optimus&flight=2026-08-19&bay=B03');
});

visit('a link to something that does not exist shows the whole site', 'model.html?flight=1999-01-01&view=nowhere&bay=Z99', async (page) => {
  await heading(page, 'Whole site');
  await address(page, '');
});

visit('the timeline steps, plays and stops', 'model.html', async (page) => {
  await page.getByRole('button', { name: 'Previous flight' }).click();
  await page.getByText('Flight 37 of 38').waitFor();
  await address(page, '?flight=2026-12-09');
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByText('Flight 38 of 38').waitFor();
  await page.getByRole('button', { name: 'Play' }).waitFor();
  await page.locator('#flight').fill('0');
  await page.getByText('Flight 1 of 38').waitFor();
  await page.getByText('This is the first flight').waitFor();
});

visit('the model turns, slides and zooms', 'model.html', async (page) => {
  const seen = [await picture(page)], changed = async (what) => { const now = await picture(page); assert.ok(!seen.includes(now), what); seen.push(now); };
  await drag(page, [120, 0]); await changed('drag');
  assert.equal(await page.locator('.model .label').count() > 0, true, 'the names come back after a move');
  await page.keyboard.down('Shift'); await drag(page, [0, 80]); await page.keyboard.up('Shift'); await changed('slide');
  await page.mouse.wheel(0, -200); await page.waitForTimeout(60); await changed('wheel');
  await page.getByRole('button', { name: 'Zoom out' }).click(); await page.waitForTimeout(60); await changed('button');
  await page.getByLabel('Highlight what changed on this flight').uncheck(); await changed('highlight');
  await page.getByLabel('Highlight what changed on this flight').check();
  await page.getByRole('button', { name: 'Reset view' }).click();
  await page.mouse.move(5, 5); await page.waitForTimeout(200);
  assert.equal(await picture(page), seen[0], 'reset');
});

visit('two fingers zoom the model, and one still turns it afterwards', 'model.html', async (page) => {
  const fingers = (steps) => page.evaluate((list) => {
    const canvas = document.querySelector('.model canvas'), box = canvas.getBoundingClientRect();
    for (const [type, id, x, y] of list) canvas.dispatchEvent(new PointerEvent('pointer' + type, { pointerId: id, pointerType: 'touch', clientX: box.x + x, clientY: box.y + y, bubbles: true }));
  }, steps), before = await picture(page);
  await fingers([['down', 1, 300, 300], ['down', 2, 400, 300], ['move', 1, 200, 300], ['move', 2, 500, 300], ['up', 1, 200, 300], ['up', 2, 500, 300]]);
  await page.waitForTimeout(60);
  const zoomed = await picture(page);
  assert.notEqual(zoomed, before);
  await fingers([['down', 3, 300, 300], ['move', 3, 380, 300], ['up', 3, 380, 300]]);
  await page.waitForTimeout(60);
  assert.notEqual(await picture(page), zoomed);
  await address(page, '');
}, { hasTouch: true });

for (const [id, name, facts] of [['optimus', 'Optimus factory', ['925 by 300 m', '444 bays', '3 floors and a roof']], ['chipfab', 'Chip fab', ['450 by 150 m', '108 bays', 'One hall, 24 m high']],
  ['cortex', 'Cortex 2 extension', ['100 by 100 m', '16 bays', 'One hall, 14 m high']], ['lonetree', 'Lone Tree Field', ['300 by 250 m', '120 bays']]]) {
  visit(`the page of ${name}`, `building.html?id=${id}`, async (page) => {
    await heading(page, name);
    assert.equal(await page.title(), `${name} · Giga Texas Build Tracker`);
    assert.deepEqual(await page.locator('.facts dt').allTextContents(), facts);
    assert.equal(await page.locator('.chart polyline').count(), await page.locator('aside .progress').count());
    assert.equal(await page.locator('.menu a[aria-current=page]').textContent(), name);
  });
}

visit('a bay can be picked on the plan, by mouse and by keyboard', 'building.html?id=optimus&flight=2026-08-19', async (page) => {
  const plan = page.locator('.plan canvas');
  await plan.click({ position: { x: 12, y: 12 } });
  await heading(page, 'Optimus factory, bay A01');
  await plan.press('ArrowRight'); await plan.press('ArrowDown'); await plan.press('ArrowUp'); await plan.press('ArrowUp');
  await heading(page, 'Optimus factory, bay A02');
  await address(page, '?id=optimus&flight=2026-08-19&bay=A02');
  await page.getByText('Bay A02. On 19 Aug 2026').waitFor();
});

visit('a structure page without a name shows the first structure', 'building.html', (page) => heading(page, 'Optimus factory'));

visit('the flights page lists flights and links to the model on that date', 'flights.html', async (page) => {
  await heading(page, 'Flights');
  const rows = page.locator('tbody tr'), more = page.getByRole('button', { name: 'Show older flights' });
  assert.equal(await rows.count(), 10);
  await more.click(); await more.click(); await more.click();
  assert.equal(await rows.count(), 38);
  assert.equal(await more.count(), 0);
  await page.getByText('Showing 38 of 38 flights').waitFor();
  await page.getByRole('link', { name: 'Site model on 19 Aug 2026' }).click();
  await page.getByText('Flight 21 of 38').waitFor();
});

visit('the camera flies to a structure when motion is welcome', 'model.html', async (page) => {
  const site = await picture(page);
  await page.getByRole('button', { name: 'Lone Tree Field' }).first().click();
  await page.waitForTimeout(250);
  const underway = await picture(page);
  await page.waitForTimeout(900);
  const there = await picture(page);
  assert.equal(new Set([site, underway, there]).size, 3);
}, { reducedMotion: 'no-preference' });

// The rule the site model is built on: a new structure or stage is data, not code. This adds an L-shaped hall
// with uneven bays, a wing with floors of its own, and solar panels on its roof, and opens every page.
it('a fifth structure and a new stage need nothing but data', async () => {
  const json = async (path) => (await fetch(`${server.url}data/${path}`)).json();
  const [manifest, catalog] = await Promise.all([json('manifest.json'), json('catalog.json')]);
  manifest.structures.push('annex');
  catalog.elements.splice(5, 0, { id: 'solar', name: 'Solar panels', per: 'bay', plan: 'fill', stages: [{ id: 'mounted', now: 'solar panels mounted', history: 'Solar panels mounted', legend: 'Solar panels', color: { tesla: '#1b2a6b', spacex: '#4059c9' } }] });
  catalog.metrics.push({ id: 'solar', name: 'Solar panels mounted', short: 'Solar', element: 'solar', atLeast: 'mounted', unit: 'bays', milestone: 'First solar panels', color: '#1b2a6b' });
  Object.values(catalog.kinds).filter((k) => k.elements.includes('roof')).forEach((k) => { k.elements.push('solar'); k.metrics.push('solar'); k.milestones.push('solar'); });
  const main = ['A01', 'A02', 'A03', 'A04', 'B01', 'B02', 'B03', 'B04', 'C01', 'C02'], wing = ['N-A01', 'N-A02'], all = [...main, ...wing];
  const files = {
    'manifest.json': manifest, 'catalog.json': catalog,
    'structures/annex.json': { id: 'annex', name: 'Annex', kind: 'building', modelRev: 1, placement: 'estimated', camera: { bearing: 150, elevation: 30, distance: 420 }, zones: [
      { id: 'main', center: [400, 1300], angle: 20, columns: [30, 20, 20, 30], rows: { count: 3, size: 25 }, omit: ['C03', 'C04'], floors: [9], top: 18 },
      { id: 'wing', prefix: 'N-', center: [505, 1338], angle: 20, columns: { count: 2, size: 25 }, rows: { count: 1, size: 30 }, floors: [], top: 9 }] },
    'progress/annex.json': { structure: 'annex', modelRev: 1, basis: 'illustrative', flights: [
      { flight: '2026-04-01', updates: [{ element: 'foundation', stage: 'poured', bays: all }] },
      { flight: '2026-06-03', updates: [{ element: 'frame', stage: 'complete', bays: all }, { element: 'floors', part: '1', stage: 'placed', bays: main }, { element: 'roof', stage: 'membrane', bays: all }, { element: 'walls', part: 'row-', stage: 'sheathing', bays: ['A01', 'A02'] }] },
      { flight: '2026-12-16', updates: [{ element: 'solar', stage: 'mounted', bays: ['A01', 'A02', 'B01', 'B02', 'C01', 'N-A01'] }] }] }
  };
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  await serveDesign(page);
  await page.route('**/data/**', (r) => { const path = new URL(r.request().url()).pathname.split('/data/')[1]; return files[path] ? r.fulfill({ json: files[path] }) : r.fallback(); });
  try {
    for (const path of ['index.html', 'flights.html', 'model.html?view=annex']) {
      await page.goto(server.url + path);
      await page.waitForSelector('main:not(.message)');
      assert.ok(await page.locator('main', { hasText: 'Annex' }).count(), path);
    }
    await page.locator('.legend', { hasText: 'Solar panels' }).waitFor();
    await page.goto(server.url + 'building.html?id=annex&bay=N-A01');
    await heading(page, 'Annex, bay N-A01');
    assert.deepEqual(await page.locator('.facts dt').allTextContents(), ['7,750 m²', '12 bays', '1 floor and a roof']);
    // 6 of the 12 bays, and 4,000 of the 7,750 square metres
    await page.locator('.progress', { hasText: 'Solar panels mounted' }).getByText('52%').waitFor();
    await page.locator('.bay').getByText('Solar panels mounted', { exact: true }).waitFor();
    await page.getByText('Bay N-A01. On 16 Dec 2026: foundation poured, steel frame complete, roof membrane finished, solar panels mounted.').waitFor();
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

visit('the debug panel switches layers and reads out the camera', 'model.html?view=chipfab&debug', async (page) => {
  const panel = page.locator('.debug'), camera = panel.getByLabel('Camera, for the data files');
  await panel.waitFor();
  assert.equal(await camera.inputValue(), '"camera": { "target": [993, 178], "bearing": 106, "elevation": 29.79, "distance": 760 }');
  let last = await picture(page);
  for (const name of ['Trees', 'Bay names', 'Site grid', 'Building ids']) {
    await panel.getByLabel(name).click();
    const now = await picture(page);
    assert.notEqual(now, last, name);
    last = now;
  }
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForFunction(() => /"distance": 543 /.test(document.querySelector('.debug textarea').value));
  await page.locator('.model canvas').hover({ position: { x: 510, y: 262 } });
  assert.match(await panel.locator('[data-pointer]').textContent(), /^Pointer: x \d+, y \d+30\.2\d+, -97\.6\d+$/);
  await address(page, '?view=chipfab&debug=');
  assert.match(await page.getByRole('link', { name: 'Open the full building page' }).getAttribute('href'), /&debug=$/);
});

// The same rule for a change: the factory gets another grid, with uneven bays, a wing and a corner missing.
it('a structure with a new grid keeps its history on every page', async () => {
  const [def, log, catalog, flights] = await Promise.all(['structures/optimus.json', 'progress/optimus.json', 'catalog.json', 'flights.json'].map(readData));
  const built = buildStructure(def, buildCatalog(catalog)), [zone] = def.zones, at = built.zones[0].at;
  const next = { ...def, modelRev: 2, zones: [
    { ...zone, columns: [...Array(8).fill(50), ...Array(3).fill(25)], center: at(237.5, 150) },
    { ...zone, id: 'south', prefix: 'S-', columns: { count: 18, size: 25 }, center: at(700, 150), omit: ['S-A17', 'S-A18', 'S-B17', 'S-B18'] }] };
  const { log: moved } = remap(built, buildStructure(next, buildCatalog(catalog)), log, buildFlights(flights));
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  await serveDesign(page);
  await page.route('**/structures/optimus.json', (r) => r.fulfill({ json: next }));
  await page.route('**/progress/optimus.json', (r) => r.fulfill({ json: moved }));
  try {
    for (const path of ['index.html', 'model.html?view=optimus&bay=A01', 'flights.html', 'building.html?id=optimus&bay=A01']) { await page.goto(server.url + path); await page.waitForSelector('main:not(.message)'); }
    assert.deepEqual(await page.locator('.facts dt').allTextContents(), ['275,000 m²', '344 bays', '3 floors and a roof']);
    await page.locator('.bay dl').getByText('Roof membrane finished').waitFor();
    // 51 % before; joined bays only count when more than half was done, so it can be a little less
    const frame = parseInt(await page.locator('.progress', { hasText: 'Steel frame up' }).locator('.value').textContent(), 10);
    assert.ok(frame >= 48 && frame <= 53, `steel frame at ${frame} %`);
    if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2, fullPage: true });
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

it('what is added by hand is drawn: roof units, a building, labels', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const see = async (change) => {
    const page = await context.newPage();
    await serveDesign(page);
    if (change) await page.route('**/site.overrides.json', async (r) => { const json = await (await r.fetch()).json(); change(json); await r.fulfill({ json }); });
    await page.goto(server.url + 'model.html');
    await page.waitForSelector('main:not(.message)');
    await page.evaluate(() => document.fonts.ready);
    return picture(page);
  };
  try {
    const [all, again, ...without] = await Promise.all([see(), see(), see((d) => { d.roofUnits = {}; }), see((d) => { delete d.buildings['cortex-2']; }), see((d) => { d.labels = []; })]);
    assert.equal(all, again);
    assert.equal(new Set([all, ...without]).size, 4);
  } finally { await context.close(); }
});

visit('fine detail shows from close by and changes nothing from afar', 'model.html?debug', async (page) => {
  const detail = page.locator('.debug').getByLabel('Fine detail'), both = async () => { const on = await picture(page); await detail.uncheck(); const off = await picture(page); await detail.check(); return [on, off]; };
  // the panel arrives after the page, and shows the bay names
  await detail.waitFor();
  const [far, plainFar] = await both();
  assert.equal(far, plainFar);
  await page.locator('.views').getByRole('button', { name: 'Chip fab' }).click();
  await heading(page, 'Chip fab');
  await page.getByRole('button', { name: 'Zoom in' }).click(); await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(80);
  const [near, plainNear] = await both();
  assert.notEqual(near, plainNear);
});

visit('the model can be drawn from anywhere', 'model.html', async (page) => {
  // close to and around every structure, low and high, on flights with every stage: nothing may break when part of a
  // building is behind the camera
  const drawn = await page.evaluate(async () => {
    const base = '/tx_construction/js/', { loadFromSite } = await import(base + 'core/dataset.js'), { SiteView } = await import(base + 'view/site-view.js');
    const data = await loadFromSite(), canvas = document.createElement('canvas');
    canvas.style.cssText = 'width:480px;height:270px'; document.body.append(canvas);
    const view = new SiteView(data); view.attach(canvas);
    let n = 0;
    for (const s of data.structures) for (const end of [s.bays[0], s.bays.at(-1)]) for (const az of [0, 1.6, 3.2, 4.8]) for (const el of [0.16, 0.5, 1.5]) {
      Object.assign(view.camera, { tx: end.center[0], ty: end.center[1], az, el, dist: 140 });
      view.draw({ flight: [9, 22, 37][n % 3], look: n % 2 ? 'tesla' : 'spacex', changes: true, bay: { structure: s.id, id: end.id } });
      view.pick(240, 135);
      n++;
    }
    return n;
  });
  assert.equal(drawn, 96);
});

visit('without ?debug the tools are not loaded', 'model.html', async (page) => {
  await page.waitForLoadState('networkidle');
  assert.deepEqual(await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /debug|workbench/.test(n))), []);
  assert.equal(await page.locator('.debug').count(), 0);
});

// ---- today's flights ----
visit('real flights link to their videos, and made-up progress is called that', 'flights.html', async (page) => {
  const first = page.locator('tbody tr').first(), href = `${newest.video}${newest.footage ? `&t=${newest.footage[0]}s` : ''}`;
  assert.equal(await first.locator('.video-title a').getAttribute('href'), href);
  assert.equal(await first.locator('.video-title').textContent(), newest.title);
  await page.getByText('What changed in the model is not: it is made up').waitFor();
  for (const [path, words] of [['index.html', 'The changes below are not'], ['model.html?view=chipfab&bay=A01', 'Made up, not seen in Joe'], ['building.html?id=chipfab&bay=A01', 'Made up, not seen in Joe']]) {
    await page.goto(server.url + path);
    await page.getByText(words).first().waitFor();
    await page.locator('.badge', { hasText: 'Illustrative progress data' }).waitFor();
  }
  await page.goto(server.url + 'model.html');
  assert.equal(await page.getByRole('link', { name: 'Watch Joe\'s video' }).getAttribute('href'), href);
}, { today: true });

visit('a hundred flights fit on a phone', 'flights.html', async (page) => {
  const flights = Array.from({ length: 110 }, (_, i) => new Date(Date.UTC(2026, 3, 1) + i * 2.5 * 864e5).toISOString().slice(0, 10)).map((date) => ({ id: date, date }));
  await page.route('**/data/flights.json', (r) => r.fulfill({ json: { ...real, flights } }));
  await page.route('**/data/progress/*.json', async (r) => { const { structure } = await (await r.fetch()).json(); await r.fulfill({ json: { structure, modelRev: 1, basis: 'illustrative', flights: [] } }); });
  for (const path of ['flights.html', 'model.html']) {
    await page.goto(server.url + path);
    await page.waitForSelector('main:not(.message)');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, path);
  }
  const bars = await page.goto(server.url + 'flights.html').then(() => page.waitForSelector('.bars')).then((b) => b.evaluate((el) => [...el.children].map((c) => c.getBoundingClientRect().width)));
  assert.equal(bars.length, 110);
  assert.ok(Math.min(...bars) > 1.5, `a bar is ${Math.min(...bars)} px wide`);
}, { viewport: { width: 390, height: 844 } });

visit('no images of the videos, and no claim that Joe takes part', 'building.html?id=optimus&bay=A01', async (page) => {
  for (const path of ['building.html?id=optimus&bay=A01', 'model.html?view=chipfab&bay=A01', 'index.html', 'flights.html']) {
    await page.goto(server.url + path);
    await page.waitForSelector('main:not(.message)');
    assert.equal(await page.locator('img, iframe, video').count(), 0, path);
    const text = await page.locator('body').innerText();
    assert.doesNotMatch(text, /Joe (checks|reviews)|narration by|\bstills?\b/i, path);
    assert.match(text, /not affiliated with or endorsed by Tesla, SpaceX or Joe Tegtmeyer/i, path);
  }
}, { today: true });

// ---- the recording page ----
it('a flight is recorded while watching it, and shows on the site', async () => {
  const written = {}, own = await serve(0, routes(async (id, text) => { written[id] = JSON.parse(text); }));
  const context = await browser.newContext({ viewport: { width: 1500, height: 1100 } }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  // a stand-in for YouTube's player, which is at 12:34
  await context.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.YT = { Player: class { constructor(el, o) { window.asked = o; } getCurrentTime() { return 754.6; } destroy() {} } }; window.onYouTubeIframeAPIReady();' }));
  const plan = page.locator('.plan-box .over'), press = (group, name) => page.getByRole('group', { name: group, exact: true }).getByRole('button', { name, exact: true }).click();
  try {
    await page.goto(new URL('/record/', own.url).href);
    await page.getByLabel('Structure').selectOption('cortex');
    await page.getByText('is made up. Start its real record').waitFor();
    await page.getByRole('button', { name: /^Start the record/ }).click();
    const asked = await page.evaluate(() => window.asked);
    assert.equal(asked.videoId, new URL(newest.video).searchParams.get('v'));
    assert.equal(asked.playerVars.start, newest.footage?.[0] ?? 0);
    await page.waitForFunction(() => document.getElementById('time').value === '12:34');

    // everything has its slab; the first two columns, dragged over, have a roof
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await press('Foundation', 'Poured');
    await page.getByRole('button', { name: 'None', exact: true }).click();
    const box = await plan.boundingBox();
    await page.mouse.move(box.x + box.width * 0.05, box.y + box.height * 0.05); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.95, { steps: 5 }); await page.mouse.up();
    await page.getByText('8 bays selected').waitFor();
    // a click takes one out again
    await plan.click({ position: { x: box.width * 0.12, y: box.height * 0.12 } });
    await page.getByText('7 bays selected').waitFor();
    await page.locator('#time').fill('20:00');
    await press('Roof', 'Membrane');
    await page.getByText('Roof, membrane: 7 bays changed.').waitFor();
    await page.getByRole('button', { name: 'Undo' }).click();
    await press('Roof', 'Deck');
    await press('Walls', 'Sheathing');
    await page.getByText('Not saved: Cortex 2 extension').waitFor();
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByText('Everything is saved').waitFor();
    assert.deepEqual(errors, []);

    const [entry] = written.cortex.flights, line = (element, part) => entry.updates.find((u) => u.element === element && u.part === part);
    assert.deepEqual([written.cortex.basis, written.cortex.flights.length, entry.flight], ['observed', 1, newest.id]);
    assert.deepEqual([line('foundation').bays.length, line('foundation').seen], [16, 754]);
    assert.deepEqual([line('roof').stage, line('roof').bays.length, line('roof').seen, line('roof').bays.includes('A01')], ['deck', 7, 1200, false]);
    assert.deepEqual(line('walls', 'row-').bays, ['A02']);

    // the site with this record: one structure is real, the others are not
    await page.route('**/data/progress/cortex.json', (r) => r.fulfill({ json: written.cortex }));
    await page.goto(own.url + 'building.html?id=cortex&bay=A02');
    await page.locator('.badge', { hasText: 'Partly illustrative progress data' }).waitFor();
    assert.equal(await page.locator('main .tag').count(), 0, 'nothing here is made up');
    assert.equal(await page.locator('.bay dl a').first().getAttribute('href'), `${newest.video}&t=1200s`);
    await page.locator('.progress', { hasText: 'Roof deck on' }).getByText('44%').waitFor();
    await page.getByRole('button', { name: 'Previous flight' }).click();
    await page.getByText('Not recorded yet on').first().waitFor();
    await page.locator('.progress', { hasText: 'Roof deck on' }).getByText('–').waitFor();
    await page.goto(own.url + 'model.html');
    assert.equal(await page.locator('.pick', { hasText: 'Cortex 2 extension' }).locator('.tag').count(), 0);
    assert.ok(await page.locator('.pick', { hasText: 'Chip fab' }).locator('.tag').count() > 0);
    assert.deepEqual(errors, []);
    if (process.env.SHOT3) { await page.goto(new URL('/record/', own.url).href); await page.getByLabel('Structure').selectOption('cortex'); await page.waitForTimeout(400); await page.getByRole('button', { name: 'All', exact: true }).click(); await page.screenshot({ path: process.env.SHOT3 }); }
  } finally { await context.close(); own.close(); }
});
});
