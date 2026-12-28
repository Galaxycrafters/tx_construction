// Tools for working on the model, on top of a SiteView: extra layers, switching layers off, and reading out
// where the camera and the pointer are, in the terms the data files use. Loaded only with ?debug in the address.
import { presetOf, project } from './camera.js';
import { bayNames, buildingIds, siteGrid } from './layers/debug.js';

export function openWorkbench(view, onChange) {
  const extra = [siteGrid, bayNames, buildingIds].map((make) => make(view.dataset)), pointer = { at: null };
  view.layers.push(...extra);
  view.hidden.add('debug-grid').add('debug-buildings');

  const follow = (e) => {
    const { W, H } = view.size();
    pointer.at = e.type === 'pointerleave' ? null : project(view.camera, W, H).ground(e.offsetX, e.offsetY);
    onChange();
  };
  const { canvas } = view, events = ['pointermove', 'pointerleave'];
  events.forEach((name) => canvas.addEventListener(name, follow));
  view.onPaint = onChange;
  view.draw();

  return {
    layers: () => [...view.layers.map((l) => ({ id: l.id, name: l.name, on: !view.hidden.has(l.id) })), { id: 'detail', name: 'Fine detail', on: view.detail }],
    show(id, on) { if (id === 'detail') view.detail = on; else if (on) view.hidden.delete(id); else view.hidden.add(id); view.draw(); },
    /** The camera as a structure file or site.overrides.json writes it down. */
    camera: () => presetOf(view.camera, view.size().aspect),
    /** The point on the ground under the pointer, in site coordinates, or null. */
    pointer: () => pointer.at,
    close() {
      events.forEach((name) => canvas.removeEventListener(name, follow));
      view.onPaint = null;
      view.layers = view.layers.filter((l) => !extra.includes(l));
    }
  };
}
