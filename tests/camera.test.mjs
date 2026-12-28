import assert from 'node:assert/strict';
import { test } from 'node:test';
import { presetCamera, presetOf, project } from '../public/js/view/camera.js';

const dataset = { structure: (id) => (id === 'hall' ? { center: [900, 780], camera: { bearing: 340.91, elevation: 28.65, distance: 1180 } } : null), site: { camera: { target: [10, 20], bearing: 0, elevation: 45, distance: 4200 } } };

test('the camera reads back as the data file wrote it, on wide and narrow screens', () => {
  for (const aspect of [0.75, 1, 2]) {
    assert.deepEqual(presetOf(presetCamera(dataset, 'hall', aspect), aspect), { target: [900, 780], bearing: 340.91, elevation: 28.65, distance: 1180 });
    assert.deepEqual(presetOf(presetCamera(dataset, 'site', aspect), aspect), dataset.site.camera);
  }
  // it never steps back further than 9 km: there the read-out gives what is shown, not what the file asked for
  assert.equal(presetOf(presetCamera(dataset, 'site', 0.6), 0.6).distance, 3600);
  const turnedTwice = { ...presetCamera(dataset, 'hall'), az: 2 * Math.PI * 2 + Math.PI / 2 };
  assert.equal(presetOf(turnedTwice).bearing, 90);
});

test('the ground under a pixel is the point that is drawn there', () => {
  const v = project(presetCamera(dataset, 'hall'), 1000, 580);
  for (const [x, y] of [[900, 780], [600, 900], [1300, 400]]) {
    const p = v.point(x, y, 0), g = v.ground(p[0], p[1]);
    assert.ok(Math.hypot(g[0] - x, g[1] - y) < 1e-6);
  }
  const low = project({ tx: 0, ty: 0, az: 0, el: 0.16, dist: 500 }, 1000, 580);
  assert.equal(low.ground(500, 0), null);
});
