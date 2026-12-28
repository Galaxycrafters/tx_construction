// Takes a picture of every page in both looks, at desk and phone width, and reports what looks broken:
// errors in the console, files that do not load, and pages that are wider than the screen.
//   node tools/shots.mjs [words to pick pages by]
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readData } from './lib.mjs';
import { serve } from './serve.mjs';

const only = process.argv.slice(2), { structures } = await readData('manifest.json');
const pages = [['home', 'index.html'], ['model', 'model.html'], ['model-structure', `model.html?view=${structures[0]}&bay=A01`],
  ...structures.map((id) => [`building-${id}`, `building.html?id=${id}`]), ['building-bay', `building.html?id=${structures[0]}&bay=A01`], ['flights', 'flights.html']]
  .filter(([name, url]) => existsSync(fileURLToPath(new URL('../public/' + url.split('?')[0], import.meta.url))) && (!only.length || only.some((w) => name.includes(w))));
const sizes = { desk: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
const todo = pages.flatMap(([name, url]) => ['tesla', 'spacex'].flatMap((look) => Object.keys(sizes).map((size) => ({ name, url, look, size }))));

await mkdir('shots', { recursive: true });
const server = await serve(), browser = await chromium.launch(), problems = [];
async function worker() {
  for (let t; (t = todo.shift());) {
    const context = await browser.newContext({ viewport: sizes[t.size], hasTouch: t.size === 'phone', isMobile: t.size === 'phone', reducedMotion: 'reduce' }), page = await context.newPage();
    const name = `${t.name}-${t.look}-${t.size}`, say = (text) => problems.push(`${name}: ${text}`);
    page.on('console', (m) => { if (m.type() === 'error') say(m.text()); });
    page.on('pageerror', (e) => say(e.message));
    page.on('response', (r) => { if (r.status() >= 400) say(`${r.status()} ${r.url()}`); });
    await page.addInitScript((look) => localStorage.setItem('gtt-look', look), t.look);
    try {
      await page.goto(server.url + t.url, { waitUntil: 'networkidle' });
      await page.waitForSelector('main:not(.message)', { timeout: 5000 });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 0) say(`${wide} px wider than the screen`);
      await page.screenshot({ path: `shots/${name}.png`, fullPage: true });
    } catch (e) { say(e.message.split('\n')[0]); }
    await context.close();
  }
}
const count = todo.length;
try { await Promise.all([1, 2, 3, 4].map(worker)); } finally { await browser.close(); server.close(); }
problems.forEach((p) => console.error(p));
console.log(`${count} pictures in shots/, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
