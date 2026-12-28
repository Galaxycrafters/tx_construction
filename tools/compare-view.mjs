// Draws the design's own model and ours at the same size and says how much of the picture differs.
// The design's renderer gets our surroundings, so this compares how things are drawn, not the state of the map.
//   node tools/compare-view.mjs [folder for the pictures]
// It is without our fine detail, which the design does not have. Cranes are left out: the design places them by its made-up schedule, we place them by the progress log.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { buildSite } from '../public/js/model/site.js';
import { toneOf } from '../public/js/view/layers/buildings.js';
import { serveDesign } from './design-data.mjs';
import { readData } from './lib.mjs';
import { serve } from './serve.mjs';

const out = process.argv[2] || 'shots/compare', LIMIT = 0.0025;
const cases = ['tesla', 'spacex'].flatMap((look) => [['site', 37], ['optimus', 37], ['optimus', 20], ['chipfab', 33], ['cortex', 37], ['lonetree', 36]].map(([view, k]) => ({ look, view, k })));

/** The design's script with our map in place of its own. */
async function reference() {
  const site = buildSite(await readData('site.geo.json'), await readData('site.overrides.json')), { layers: l } = site, outlines = (list) => list.map((x) => x.outline);
  const geo = {
    b: l.buildings.map((b) => [b.height, ...b.outline]), r: l.roads.map((r) => [r.width, ...r.line]), v: l.rivers.map((r) => [r.width, ...r.line]), p: l.parking.map((p) => [p.angle, ...p.outline]),
    w: outlines(l.water), c: outlines(l.construction), t: outlines(l.woodland), s: outlines(l.substations), e: l.trees, u: Object.values(site.roofUnits).flat(), l: site.labels.map((x) => [x.text, ...x.at, x.height])
  };
  const script = await readFile(new URL('./reference/site.js', import.meta.url), 'utf8');
  return script.replace(/const GEO = \{.*\};/, () => `const GEO = ${JSON.stringify(geo)};`).replace('tone: n % 3', `tone: ${JSON.stringify(l.buildings.map((b) => toneOf(b.id)))}[n]`);
}

const script = await reference();
await mkdir(out, { recursive: true });
const server = await serve(), browser = await chromium.launch(), todo = [...cases];
let failed = 0;
async function worker() {
  const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0">' }));
  await serveDesign(page);
  await page.goto(server.url + 'blank.html');
  await page.addScriptTag({ content: script });
  for (let c; (c = todo.shift());) {
    const r = await page.evaluate(async ({ look, view, k }) => {
      const base = '/tx_construction/js/', { loadFromSite } = await import(base + 'core/dataset.js'), { SiteView } = await import(base + 'view/site-view.js');
      const data = (window.data ||= await loadFromSite()), T = window.GTT;
      const canvas = () => { const el = document.createElement('canvas'); el.style.cssText = 'display:block;width:1000px;height:580px'; document.body.append(el); return el; };
      document.body.replaceChildren();
      const a = canvas(), b = canvas();
      const model = new T.Model(view); model.attach(a, {});
      const ours = new SiteView(data, view); ours.hidden.add('cranes'); ours.detail = false; ours.attach(b);
      model.draw({ k, bay: null, changes: true, look });
      ours.draw({ flight: k, bay: null, changes: true, look });
      const px = (el) => el.getContext('2d').getImageData(0, 0, el.width, el.height).data, p = px(a), q = px(b);
      let n = 0;
      for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 24) n++;
      return { share: n / (p.length / 4), pictures: [a, b].map((el) => el.toDataURL().split(',')[1]) };
    }, c);
    const name = `${c.look}-${c.view}-${c.k}`;
    await Promise.all(['design', 'site'].map((who, i) => writeFile(`${out}/${name}-${who}.png`, Buffer.from(r.pictures[i], 'base64'))));
    if (r.share > LIMIT) failed++;
    console.log(`${r.share > LIMIT ? 'DIFFERS' : 'ok     '} ${name}: ${(r.share * 100).toFixed(2)} % of pixels`);
  }
}
try { await Promise.all([1, 2, 3, 4].map(worker)); } finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);
