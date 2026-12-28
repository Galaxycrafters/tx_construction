// Draws the design's own model and ours at the same size and says how much of the picture differs.
//   node tools/compare-view.mjs [folder for the pictures]
// Cranes are left out: the design places them by its made-up schedule, we place them by the progress log.
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const out = process.argv[2] || 'shots/compare', LIMIT = 0.0025;
const cases = ['tesla', 'spacex'].flatMap((look) => [['site', 37], ['optimus', 37], ['optimus', 20], ['chipfab', 33], ['cortex', 37], ['lonetree', 36]].map(([view, k]) => ({ look, view, k })));

await mkdir(out, { recursive: true });
const server = await serve(), browser = await chromium.launch(), todo = [...cases];
let failed = 0;
async function worker() {
  const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0">' }));
  await page.goto(server.url + 'blank.html');
  await page.addScriptTag({ path: fileURLToPath(new URL('./reference/site.js', import.meta.url)) });
  for (let c; (c = todo.shift());) {
    const r = await page.evaluate(async ({ look, view, k }) => {
      const base = '/tx_construction/js/', { loadFromSite } = await import(base + 'core/dataset.js'), { SiteView } = await import(base + 'view/site-view.js');
      const data = (window.data ||= await loadFromSite()), T = window.GTT;
      const canvas = () => { const el = document.createElement('canvas'); el.style.cssText = 'display:block;width:1000px;height:580px'; document.body.append(el); return el; };
      document.body.replaceChildren();
      const a = canvas(), b = canvas();
      const model = new T.Model(view); model.attach(a, {});
      const ours = new SiteView(data, view); ours.hidden.add('cranes'); ours.attach(b);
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
