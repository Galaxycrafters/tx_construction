// The recording page. You watch a flight in YouTube's own player, select bays on the plan, and say what stands there.
import { loadFromSite } from '/tx_construction/js/core/dataset.js';
import { videoAt } from '/tx_construction/js/core/flights.js';
import { buildProgress } from '/tx_construction/js/core/progress.js';
import { compassName, SIDES } from '/tx_construction/js/model/structure.js';
import { html, render, useEffect, useLayoutEffect, useMemo, useRef, useState } from '/tx_construction/js/vendor/htm-preact.js';
import { drawPlan, planBox, planShape } from '/tx_construction/js/view/plan.js';
import { clockOf, entryOf, forget, look, removeUpdate, secondsOf, setStage, startRecord } from '/tx_construction/js/core/edit-log.js';

const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;

function Recorder({ data }) {
  const { flights } = data;
  const [id, setId] = useState(data.structures[0].id), [k, setK] = useState(flights.last), [selected, select] = useState(new Set());
  // the logs that were changed here, and how they were before each change
  const [edits, setEdits] = useState({}), [past, setPast] = useState([]), [note, setNote] = useState(null), [follow, setFollow] = useState(true), [time, setTime] = useState('');
  const [saved, setSaved] = useState({}), player = useRef(null);
  const base = data.structure(id), flight = flights.list[k], log = edits[id] ?? saved[id] ?? (base.progress.madeUp ? null : base.log), dirty = Object.keys(edits);
  const structure = useMemo(() => (log ? { ...base, progress: buildProgress(base, log, flights) } : base), [base, log]), entry = log && entryOf(log, flight.id);

  const change = (next) => { setPast([...past, { id, log: edits[id] }]); setEdits({ ...edits, [id]: next }); };
  const undo = () => { const last = past.at(-1), rest = { ...edits, [last.id]: last.log }; if (!last.log) delete rest[last.id]; setPast(past.slice(0, -1)); setEdits(rest); setId(last.id); setNote(null); };
  const go = (change) => { change(); select(new Set()); setNote(null); };

  useEffect(() => { const ask = (e) => { if (dirty.length) e.preventDefault(); }; addEventListener('beforeunload', ask); return () => removeEventListener('beforeunload', ask); }, [dirty.length]);
  // the moment in the video, as long as nobody types another one
  useEffect(() => { if (!follow) return undefined; const timer = setInterval(() => { const t = player.current?.getCurrentTime?.(); if (t) setTime(clockOf(Math.floor(t))); }, 500); return () => clearInterval(timer); }, [follow]);
  useEffect(() => { setTime(''); setFollow(true); }, [k]);

  const moment = secondsOf(time);
  function apply(parts, stage, words) {
    const r = setStage(log, base, flights, flight.id, { parts, stage, bays: [...selected], seen: moment });
    change(r.log);
    setNote({ text: `${words}: ${count(r.changed, 'bay')} changed${r.missing ? `. ${count(r.missing, 'bay')} left out, because there is no such part there` : ''}.` });
  }
  async function save() {
    setNote({ text: 'Saving…' });
    const problems = [], done = {};
    for (const s of dirty) {
      const res = await fetch('progress/' + s, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(edits[s]) }).catch(() => null);
      if (res?.ok) done[s] = edits[s]; else problems.push(...(res ? (await res.json()).problems : ['The recording tool does not answer. Is it still running?']));
    }
    setSaved({ ...saved, ...done }); setEdits(Object.fromEntries(Object.entries(edits).filter(([s]) => !done[s]))); setPast([]);
    setNote(problems.length ? { problem: true, text: problems.join('. ') } : { text: 'Saved in public/data/progress/. Commit the files to put them on the site.' });
  }

  return html`
    <header class="bar">
      <h1 class="grow">Record a flight</h1>
      <span class="small muted" role="status">${dirty.length ? `Not saved: ${dirty.map((s) => data.structure(s).name).join(', ')}` : 'Everything is saved'}</span>
      <button type="button" class="btn" disabled=${!past.length} onClick=${undo}>Undo</button>
      <button type="button" class="btn primary" disabled=${!dirty.length} onClick=${save}>Save</button>
    </header>
    <main class="cols">
      <div class="col">
        <label>Flight <select value=${k} onChange=${(e) => go(() => setK(Number(e.target.value)))}>${[...flights.list].reverse().map((f) => html`<option value=${f.index}>${f.label}${f.title ? ' · ' + f.title : ''}</option>`)}</select></label>
        <${Player} key=${flight.id} flight=${flight} handle=${player} />
        <p class="small muted">The video plays in YouTube's own player. Nothing is downloaded.${flight.video && html` <a href=${flight.video} target="_blank" rel="noopener">Open it on YouTube</a>`}</p>
        ${log && html`<${Entry} data=${data} structure=${structure} flight=${flight} entry=${entry}
          onRemove=${(i) => change(removeUpdate(log, flight.id, i))} onLook=${() => change(look(log, flights, flight.id))} onForget=${() => change(forget(log, flight.id))} />`}
      </div>
      <div class="col">
        <label>Structure <select value=${id} onChange=${(e) => go(() => setId(e.target.value))}>${data.structures.map((s) => html`<option value=${s.id}>${s.name}${s.progress.madeUp && !edits[s.id] && !saved[s.id] ? ' (made up so far)' : ''}</option>`)}</select></label>
        ${!log ? html`
          <div class="card">
            <p>The progress of ${base.name} is made up. Start its real record with the flight on the left, by noting everything that stands there. Bays you say nothing about then count as not started, and earlier flights as not recorded.</p>
            <p>The made-up progress of this structure goes when you save.</p>
            <div><button type="button" class="btn primary" onClick=${() => change(look(startRecord(base), flights, flight.id))}>Start the record on ${flight.label}</button></div>
          </div>` : html`
          <${Plan} structure=${structure} flight=${k} selected=${selected} onSelect=${select} />
          <div class="row">
            <span class="grow" role="status">${count(selected.size, 'bay')} selected${selected.size === 1 ? `: ${[...selected][0]}` : ''}. Click bays, or drag over them.</span>
            <button type="button" class="btn quiet" onClick=${() => select(new Set(base.bays.map((b) => b.id)))}>All</button>
            <button type="button" class="btn quiet" onClick=${() => select(new Set())}>None</button>
          </div>
          <div class="row">
            <label for="time">Seen at</label>
            <input id="time" type="text" size="7" placeholder="12:34" value=${time} onInput=${(e) => { setFollow(false); setTime(e.target.value); }} />
            <label class="row"><input type="checkbox" checked=${follow} onChange=${(e) => setFollow(e.target.checked)} /> follow the video</label>
            ${time && moment === undefined && html`<span class="problem small">Write a time as 12:34, or leave it empty</span>`}
          </div>
          <${Stages} structure=${base} selected=${selected} disabled=${!selected.size || (time && moment === undefined)} onApply=${apply} />`}
        ${note && html`<p role="status" class=${note.problem ? 'problem' : ''}>${note.text}</p>`}
      </div>
    </main>`;
}

// ---- the video ----
let api;
const youtube = () => (api ||= new Promise((resolve, reject) => {
  window.onYouTubeIframeAPIReady = () => resolve(window.YT);
  document.head.append(Object.assign(document.createElement('script'), { src: 'https://www.youtube.com/iframe_api', onerror: () => { api = null; reject(new Error('offline')); } }));
}));

function Player({ flight, handle }) {
  const box = useRef(), [problem, setProblem] = useState(null), id = flight.page && new URL(flight.page).searchParams.get('v');
  useEffect(() => {
    if (!id) return undefined;
    let gone = false, p = null;
    youtube().then((YT) => {
      if (gone) return;
      const spot = box.current.appendChild(document.createElement('div'));
      p = handle.current = new YT.Player(spot, {
        videoId: id, host: 'https://www.youtube-nocookie.com', playerVars: { start: flight.footage?.[0] ?? 0, origin: location.origin, playsinline: 1 },
        events: { onError: () => setProblem('YouTube does not play this video here. Open it on YouTube, and type the time yourself.') }
      });
    }, () => setProblem('YouTube could not be reached. You can still record, and type the time yourself.'));
    return () => { gone = true; handle.current = null; p?.destroy?.(); };
  }, []);
  // the player puts itself in the inner box, which Preact does not touch
  return html`<div class="player">${problem || !id ? html`<p class="muted">${problem || 'This flight has no video.'}</p>` : html`<div ref=${box} style=${{ width: '100%', height: '100%' }}></div>`}</div>`;
}

// ---- the plan ----
function Plan({ structure, flight, selected, onSelect }) {
  const [pointed, hover] = useState(null), { normals } = structure.zones[0], end = (side) => { const name = compassName(normals[side]); return name[0].toUpperCase() + name.slice(1); };
  const plan = useRef(), over = useRef(), drag = useRef(null), { width, height } = planShape(structure), draw = useRef();
  draw.current = () => {
    drawPlan(plan.current, structure, { flight, bay: null, changes: true, look: document.documentElement.dataset.look || 'tesla' });
    const el = over.current, dpr = Math.min(2, devicePixelRatio || 1), ctx = el.getContext('2d'), box = planBox(plan.current, structure);
    el.width = Math.round(el.clientWidth * dpr); el.height = Math.round(el.clientHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#1668e3'; ctx.fillStyle = 'rgba(22,104,227,0.28)';
    for (const bay of structure.bays) if (selected.has(bay.id)) { const b = box(bay); ctx.fillRect(b.x, b.y, b.w - 1, b.h - 1); ctx.strokeRect(b.x + 1, b.y + 1, b.w - 3, b.h - 3); }
    if (drag.current?.moved) { const { x0, y0, x, y } = drag.current; ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.strokeRect(Math.min(x0, x), Math.min(y0, y), Math.abs(x - x0), Math.abs(y - y0)); ctx.setLineDash([]); }
  };
  useLayoutEffect(() => draw.current());
  useLayoutEffect(() => { const o = new ResizeObserver(() => draw.current()); o.observe(plan.current); return () => o.disconnect(); }, []);
  const at = (e) => { const r = over.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e) => { const p = at(e); drag.current = { x0: p.x, y0: p.y, ...p, moved: false }; over.current.setPointerCapture(e.pointerId); };
  const under = (p) => { const box = planBox(plan.current, structure); return structure.bays.find((bay) => { const q = box(bay); return p.x >= q.x && p.x < q.x + q.w && p.y >= q.y && p.y < q.y + q.h; })?.id ?? null; };
  const move = (e) => { const d = drag.current; hover(under(at(e))); if (!d) return; Object.assign(d, at(e)); d.moved ||= Math.hypot(d.x - d.x0, d.y - d.y0) > 5; draw.current(); };
  const up = () => {
    const d = drag.current, box = planBox(plan.current, structure), next = new Set(selected);
    if (!d) return;
    drag.current = null;
    const [l, r] = [d.x0, d.x].sort((a, b) => a - b), [t, b] = [d.y0, d.y].sort((a, c) => a - c);
    const hit = structure.bays.filter((bay) => { const q = box(bay); return q.x < r + 0.5 && q.x + q.w > l && q.y < b + 0.5 && q.y + q.h > t; }).map((bay) => bay.id);
    // a click turns one bay on or off; dragging over bays adds them
    if (d.moved) hit.forEach((x) => next.add(x)); else if (hit[0]) { if (!next.delete(hit[0])) next.add(hit[0]); }
    onSelect(next);
  };
  const wide = { maxWidth: Math.min(1000, 520 * width / height) + 'px' };
  return html`
    <div class="row small muted" style=${wide}><span class="grow">${end('row-')} side, row A</span><span>${pointed ? `Bay ${pointed}` : ''}</span></div>
    <div class="plan-box" style=${wide}>
      <canvas ref=${plan} style=${{ aspectRatio: `${width} / ${height}` }}></canvas>
      <canvas ref=${over} class="over" aria-label="Bays. Drag to select several." onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${() => { drag.current = null; draw.current(); }} onPointerLeave=${() => hover(null)}></canvas>
    </div>
    <div class="row small muted" style=${wide}><span class="grow">${end('col-')} end, column 01</span><a href=${`/tx_construction/model.html?view=${structure.id}&debug`} target="_blank" rel="noopener">Bay names in the model</a><span class="grow" style=${{ textAlign: 'right' }}>${end('col+')} end</span></div>`;
}

// ---- what stands there ----
function Stages({ structure, selected, disabled, onApply }) {
  const [floors, setFloors] = useState('all'), [side, setSide] = useState('all'), { normals } = structure.zones[0];
  const outer = SIDES.filter((s) => structure.bays.some((b) => selected.has(b.id) && b.sides.some((x) => x.id === s && x.outer)));
  return html`<div>${structure.kind.elements.filter((e) => structure.partsOfElement(e.id).length).map((e) => {
    const parts = structure.partsOfElement(e.id).filter((p) => (e.per === 'floor' ? floors === 'all' || p.part === floors : e.per === 'side' ? (side === 'all' ? outer.includes(p.part) : p.part === side) : true));
    const pick = (value, set, options) => html`<select aria-label=${`Which ${e.per} of ${e.name.toLowerCase()}`} value=${value} onChange=${(x) => set(x.target.value)}>${options.map(([v, name]) => html`<option value=${v}>${name}</option>`)}</select>`;
    const button = (stage, name, color) => html`<button type="button" class="btn" disabled=${disabled || !parts.length} onClick=${() => onApply(parts.map((p) => p.key), stage, `${e.name}, ${name.toLowerCase()}`)}>${color && html`<i style=${{ background: color }}></i>`}${name}</button>`;
    return html`
      <div class="element" key=${e.id}>
        <span class="strong">${e.name}</span>
        <div class="choices" role="group" aria-label=${e.name}>
          ${e.per === 'floor' && pick(floors, setFloors, [['all', 'All floors'], ...Array.from({ length: structure.floors }, (_, i) => [String(i + 1), `Floor ${i + 1}`])])}
          ${e.per === 'side' && pick(side, setSide, [['all', 'All outer sides'], ...SIDES.map((s) => [s, `${compassName(normals[s])} side`])])}
          ${e.stages.map((s) => button(s.id, nameOf(s), s.color.tesla))}
          ${button(null, 'Not there', null)}
        </div>
      </div>`;
  })}</div>`;
}
const nameOf = (stage) => { const words = stage.id.replace(/-/g, ' '); return words[0].toUpperCase() + words.slice(1); };

// ---- what this flight has so far ----
function Entry({ data, structure, flight, entry, onRemove, onLook, onForget }) {
  const { from } = structure.progress, { normals } = structure.zones[0];
  const words = (u) => { const e = data.catalog.element(u.element), part = u.part && (e.per === 'side' ? `${compassName(normals[u.part])} side` : `floor ${u.part}`); return `${e.name}${part ? `, ${part}` : ''}: ${u.stage ? u.stage.replace(/-/g, ' ') : 'not there'}`; };
  return html`
    <section class="card">
      <h2>${structure.name} on ${flight.label}</h2>
      ${!entry ? html`<p class="muted">${flight.index < from ? 'The record starts later. Noting something here makes it start on this flight.' : 'Not looked at yet.'}</p><div><button type="button" class="btn" onClick=${onLook}>Nothing changed on this flight</button></div>`
        : html`
        <p class="muted">${flight.index === from ? 'The first flight in the record: note everything that stands there.' : entry.updates.length ? 'Changes since the flight before:' : 'Looked at: nothing changed.'}</p>
        <ul class="lines">${entry.updates.map((u, i) => html`<li><span class="grow">${words(u)}. ${count(u.bays.length, 'bay')}${u.bays.length < 5 ? ` (${u.bays.join(', ')})` : ''}</span>${u.seen !== undefined && html`<a href=${videoAt(flight, u.seen)} target="_blank" rel="noopener">${clockOf(u.seen)}</a>`}<button type="button" class="link" onClick=${() => onRemove(i)}>Remove</button></li>`)}</ul>
        <div><button type="button" class="link" onClick=${onForget}>Forget this flight</button></div>`}
    </section>`;
}

const root = document.getElementById('app');
loadFromSite().then(async (data) => {
  // the page edits the logs themselves, not only what the site makes of them
  await Promise.all(data.structures.map(async (s) => { s.log = await (await fetch(`/tx_construction/data/progress/${s.id}.json`)).json(); }));
  render(html`<${Recorder} data=${data} />`, root);
}, (e) => { root.textContent = `The site data could not be loaded: ${e.message}`; });
