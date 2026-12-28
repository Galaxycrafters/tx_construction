// The panel of the workbench, over the model. See js/view/workbench.js.
import { html, useEffect, useRef, useState } from '../../vendor/htm-preact.js';
import { openWorkbench } from '../../view/workbench.js';

const cameraText = ({ target, bearing, elevation, distance }) => `"camera": { "target": [${target.join(', ')}], "bearing": ${bearing}, "elevation": ${elevation}, "distance": ${distance} }`;

export function DebugPanel({ view }) {
  const bench = useRef(null), [, refresh] = useState(0);
  useEffect(() => {
    bench.current = openWorkbench(view, () => refresh((n) => n + 1));
    refresh((n) => n + 1);
    return () => bench.current.close();
  }, [view]);
  if (!bench.current) return null;
  const { layers, show, camera, pointer } = bench.current, at = pointer(), map = at && view.dataset.site.geography?.toMap(...at);
  return html`
    <details class="debug" open>
      <summary>Debug</summary>
      <fieldset>
        <legend>Layers</legend>
        ${layers().map((l) => html`<label key=${l.id}><input type="checkbox" checked=${l.on} onChange=${(e) => show(l.id, e.target.checked)} />${l.name}</label>`)}
      </fieldset>
      <label class="read">Camera, for the data files<textarea readonly rows="4" value=${cameraText(camera())} onFocus=${(e) => e.target.select()}></textarea></label>
      <div class="read" data-pointer>${at ? `Pointer: x ${Math.round(at[0])}, y ${Math.round(at[1])}` : 'Pointer: not on the ground'}${map && html`<br />${map.lat.toFixed(5)}, ${map.lon.toFixed(5)}`}</div>
    </details>`;
}
