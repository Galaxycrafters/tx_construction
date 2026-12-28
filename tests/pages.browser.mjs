// Clicks through the pages in a real browser, the way a visitor would.
//   npm run test:pages        (needs npx playwright install --with-deps chromium)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from '../tools/serve.mjs';

let server, browser;
before(async () => { [server, browser] = await Promise.all([serve(), chromium.launch()]); });
after(async () => { await browser.close(); server.close(); });

/** Opens a page of the site, runs the steps, and fails on any error the page reports. */
const visit = (name, path, steps, options = {}) => test(name, { concurrency: true }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', ...options }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(server.url + path);
    await page.waitForSelector('main:not(.message)');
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
