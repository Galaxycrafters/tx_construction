// The 3D model as a part of a page. It is the only place that touches SiteView.
import { html, useEffect, useLayoutEffect, useRef, useState } from '../../vendor/htm-preact.js';
import { SiteView } from '../../view/site-view.js';
import { param } from '../url-state.js';
import { Minus, Plus } from './icons.js';

/**
 * `state` is what to show, as SiteView.draw takes it. `view` is 'site' or a structure's id; changing it flies
 * there. `handle` is a ref that gets the SiteView. `own`: the model is what the page is about.
 */
export function Model({ data, view = 'site', state, label, own, handle, onPick, onMove, children }) {
  const canvas = useRef(), site = useRef(), latest = useRef({});
  latest.current = { onPick, onMove };

  useLayoutEffect(() => {
    const v = site.current = new SiteView(data, view);
    if (handle) handle.current = v;
    v.attach(canvas.current, { own, onPick: onPick && ((bay) => latest.current.onPick(bay)), onMove: (on) => latest.current.onMove && latest.current.onMove(on) });
    const redraw = () => { if (v.canvas) v.draw(); }, resize = new ResizeObserver(() => { redraw(); latest.current.onMove && latest.current.onMove(false); });
    resize.observe(canvas.current);
    document.fonts.ready.then(redraw);
    return () => { resize.disconnect(); v.detach(); };
  }, [data]);
  useLayoutEffect(() => { if (site.current.view !== view) site.current.flyTo(view); }, [view]);
  useLayoutEffect(() => { site.current.draw(state); });

  return html`
    <div class="model">
      <canvas ref=${canvas} tabindex="0" role="application" aria-label=${label + '. Arrow keys turn it, plus and minus zoom.'}></canvas>
      ${children}
      <${Debug} site=${site} />
    </div>`;
}

// with ?debug in the address, the tools for working on the model; without it they are not even loaded
function Debug({ site }) {
  const [Panel, set] = useState(null);
  useEffect(() => { if (param('debug') !== null) import('./debug-panel.js').then((m) => set(() => m.DebugPanel)); }, []);
  return Panel && html`<${Panel} view=${site.current} />`;
}

export const ZoomButtons = ({ site }) => html`
  <div class="zoom">
    <button type="button" class="btn icon" aria-label="Zoom in" onClick=${() => site.current.zoomBy(1 / 1.4)}><${Plus} /></button>
    <button type="button" class="btn icon" aria-label="Zoom out" onClick=${() => site.current.zoomBy(1.4)}><${Minus} /></button>
  </div>`;
