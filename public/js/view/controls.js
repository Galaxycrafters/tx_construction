// Mouse, touch and keyboard on the model. Reports what the user wants; the view decides what to do with it.
//   turn(dx, dy)  slide(dx, dy)  zoom(factor)  tap(x, y)  start()  end()
const TURN = 0.006, TILT = 0.005, STEP = 40;

/** `own`: the model is what the page is about, so it takes the wheel and every touch. Otherwise the page still scrolls. */
export function addControls(canvas, on, { own = false } = {}) {
  const pointers = new Map();
  let moved = false, slide = false, spread = 0;
  const middle = () => { const p = [...pointers.values()]; return [p.reduce((s, q) => s + q.x, 0) / p.length, p.reduce((s, q) => s + q.y, 0) / p.length]; };
  const apart = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const begin = () => { if (!moved) { moved = true; on.start(); } };
  const spot = (e) => ({ x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });

  const down = (e) => {
    if (e.pointerType === 'mouse' && e.button) return;
    if (!pointers.size) { moved = false; slide = e.shiftKey; }
    pointers.set(e.pointerId, spot(e));
    if (pointers.size === 2) spread = apart();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* it still works while the pointer is over the canvas */ }
  };
  const move = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    // a finger or hand is never quite still: only a real movement counts
    if (!moved && pointers.size === 1 && Math.abs(e.clientX - p.x0) + Math.abs(e.clientY - p.y0) < 5) return;
    begin();
    const before = middle();
    p.x = e.clientX; p.y = e.clientY;
    const after = middle(), dx = after[0] - before[0], dy = after[1] - before[1];
    if (pointers.size === 2) { const now = apart(); if (now && spread) on.zoom(spread / now); spread = now; }
    if (pointers.size > 1 || slide) on.slide(dx, dy); else on.turn(-dx * TURN, dy * TILT);
  };
  const up = (e) => {
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    if (moved) on.end(); else if (e.type === 'pointerup') on.tap(e.offsetX, e.offsetY);
    moved = false;
  };
  const wheel = (e) => { if (!own && !e.ctrlKey) return; e.preventDefault(); on.zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12); };
  const key = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrow = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (arrow) { if (e.shiftKey) on.slide(arrow[0] * STEP, arrow[1] * STEP); else on.turn(-arrow[0] * STEP * TURN / 2, arrow[1] * STEP * TILT / 2); }
    else if (e.key === '+' || e.key === '=') on.zoom(1 / 1.2);
    else if (e.key === '-') on.zoom(1.2);
    else return;
    e.preventDefault();
    on.end();
  };

  const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, wheel, keydown: key };
  for (const [name, fn] of Object.entries(events)) canvas.addEventListener(name, fn, { passive: false });
  canvas.style.touchAction = own ? 'none' : 'pan-y';
  return () => { for (const [name, fn] of Object.entries(events)) canvas.removeEventListener(name, fn); };
}
