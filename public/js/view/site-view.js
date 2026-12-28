// The 3D model. Pages use only what is public here: attach, detach, draw, flyTo, zoomBy, pick and labels.
// It is drawn on a 2D canvas, layer by layer. A layer is one file in layers/ that draws one kind of thing;
// adding or refining one touches nothing else.
import { between, presetCamera, project, slid, turned, zoomed } from './camera.js';
import { addControls } from './controls.js';
import { buildFrame } from './frame.js';
import { annotations } from './layers/annotations.js';
import { buildings } from './layers/buildings.js';
import { cranes } from './layers/cranes.js';
import { contents, topLevel } from './layers/elements.js';
import { structures } from './layers/structures.js';
import { terrain } from './layers/terrain.js';
import { trees } from './layers/trees.js';
import { PALETTES } from './palettes.js';

// in this order, for what lies on the ground
const LAYERS = [terrain, structures, cranes, buildings, trees, annotations];
const FLIGHT_TIME = 700;

export class SiteView {
  /** `view` is 'site' or the id of a structure. */
  constructor(dataset, view = 'site', layers = LAYERS) {
    this.dataset = dataset;
    this.view = view;
    this.layers = layers.map((make) => make(dataset));
    this.hidden = new Set();
    /** The finer drawing from close by. Without it the model is drawn exactly as in the design. */
    this.detail = true;
    this.state = { flight: dataset.flights.last, bay: null, changes: true, look: 'tesla' };
  }

  /** onPick({ structure, id }) gets a clicked bay. onMove(true) and onMove(false) go around every camera move. */
  attach(canvas, { onPick, onMove, own } = {}) {
    this.canvas = canvas;
    this.onMove = onMove || (() => {});
    this.camera = presetCamera(this.dataset, this.view, this.size().aspect);
    this.release = addControls(canvas, {
      start: () => { this.stop(); this.onMove(true); },
      end: () => this.onMove(false),
      turn: (az, el) => this.look(turned(this.camera, az, el)),
      slide: (dx, dy) => this.look(slid(this.camera, dx, dy, this.size().H)),
      zoom: (f) => this.zoomBy(f),
      tap: (x, y) => { const hit = onPick && this.pick(x, y); if (hit) onPick(hit); }
    }, { own });
  }
  detach() {
    this.stop();
    clearTimeout(this.settle);
    cancelAnimationFrame(this.pending);
    if (this.release) this.release();
    this.canvas = this.release = null;
  }

  /** state: { flight: its number, bay: { structure, id } or null, changes: highlight them, look } */
  draw(state) {
    if (state) this.state = state;
    cancelAnimationFrame(this.pending);
    this.pending = 0;
    if (this.canvas) this.paint();
  }
  zoomBy(factor) {
    this.stop();
    this.onMove(true);
    this.look(zoomed(this.camera, factor));
    clearTimeout(this.settle);
    this.settle = setTimeout(() => this.onMove(false), 140);
  }
  flyTo(view) {
    this.stop();
    this.view = view;
    const from = this.camera, to = presetCamera(this.dataset, view, this.size().aspect);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { this.camera = to; this.draw(); this.onMove(false); return; }
    this.onMove(true);
    let start = 0;
    const step = (now) => {
      start ||= now;
      const u = Math.min(1, (now - start) / FLIGHT_TIME);
      this.camera = u < 1 ? between(from, to, u) : to;
      this.draw();
      if (u < 1) this.flying = requestAnimationFrame(step); else this.onMove(false);
    };
    this.flying = requestAnimationFrame(step);
  }

  /** Where on the canvas to put the name of each tracked structure. */
  labels() {
    const { W, H } = this.size(), v = project(this.camera, W, H);
    return this.dataset.structures.flatMap((s) => {
      const p = v.point(...s.center, s.height + 28);
      return p && p[0] > 60 && p[0] < W - 60 && p[1] > 40 && p[1] < H - 70 ? [{ id: s.id, name: s.name, x: Math.round(p[0]), y: Math.round(p[1]) }] : [];
    });
  }
  /** The bay under a point of the canvas, as { structure, id }, or null. */
  pick(x, y) {
    const { W, H } = this.size(), v = project(this.camera, W, H);
    let best = null;
    for (const s of this.dataset.structures) for (const bay of s.bays) {
      const z = bay.zone.levels[topLevel(bay, contents(s, bay, this.state.flight))];
      const top = bay.corners.map((n) => v.point(...bay.zone.nodes[n], z));
      if (!top.includes(null) && inside(top, x, y) && (!best || top[0][2] < best.d)) best = { d: top[0][2], structure: s.id, id: bay.id };
    }
    return best && { structure: best.structure, id: best.id };
  }

  // ---- inside ----
  size() { const W = this.canvas.clientWidth || 1000, H = this.canvas.clientHeight || 580; return { W, H, aspect: W / H }; }
  stop() { cancelAnimationFrame(this.flying); }
  // several moves can come in between two frames; they are drawn once
  look(camera) { this.camera = camera; this.pending ||= requestAnimationFrame(() => this.draw()); }

  paint() {
    const { canvas, state } = this, { W, H } = this.size(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const pal = PALETTES[state.look] || PALETTES.tesla, w = Math.round(W * dpr), h = Math.round(H * dpr);
    this.shade ||= document.createElement('canvas');
    for (const c of [canvas, this.shade]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const ctx = canvas.getContext('2d'), shade = this.shade.getContext('2d');
    for (const c of [ctx, shade]) c.setTransform(dpr, 0, 0, dpr, 0, 0);
    shade.clearRect(0, 0, W, H);
    ctx.lineJoin = ctx.lineCap = 'round';
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.6);
    sky.addColorStop(0, pal.sky[0]); sky.addColorStop(1, pal.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    const frame = buildFrame(ctx, shade, project(this.camera, W, H), { ...state, pal, camera: this.camera, detail: this.detail });
    const shown = this.layers.filter((l) => !this.hidden.has(l.id));
    for (const l of shown) if (l.draw) l.draw(frame);
    frame.finish();
    for (const l of shown) if (l.overlay) l.overlay(frame);
    if (this.onPaint) this.onPaint();
  }
}

function inside(pts, x, y) {
  let on = false;
  pts.forEach((a, i) => { const b = pts[(i + pts.length - 1) % pts.length]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) on = !on; });
  return on;
}
