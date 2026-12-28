// One drawing of the model. Every layer gets a frame, and draws through it:
//   straight away, for what lies flat on the ground;
//   with stand(), for what stands up: that is drawn afterwards, from far to near;
//   with cast(), for the shadow it throws.
const SHADOW = [0.55, 0.42];             // metres of shadow per metre of height
export const SUN = [-0.795, -0.607];     // the direction the light comes from, along the ground

/**
 * The point a share t of the way from p to q, as seen in perspective: halfway along a wall is not halfway on screen.
 * Below 0 and above 1 it goes on past the ends. Points are [x, y, distance].
 */
export function between(p, q, t) {
  const d = p[2] + (q[2] - p[2]) * t;
  return [(p[0] * p[2] * (1 - t) + q[0] * q[2] * t) / d, (p[1] * p[2] * (1 - t) + q[1] * q[2] * t) / d, d];
}

export function buildFrame(ctx, shade, view, state) {
  const { point, eye } = view, items = [];

  const fill = (c, pts, color, stroke, width = 1) => {
    if (!pts || pts.includes(null)) return;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
    if (color) { c.fillStyle = color; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  };

  return {
    ...view, ...state, ctx,
    fill: (pts, color, stroke, width) => fill(ctx, pts, color, stroke, width),
    segment(a, b, color, width) {
      if (!a || !b) return;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    },
    /** The colour of outlines, at some strength. */
    edge: (alpha) => `rgba(${state.pal.line},${alpha})`,
    /** Pixels per metre at a distance. */
    scale: (distance) => view.F / distance,
    /** Whether any of this can be on screen, give or take a margin in pixels. */
    visible(pts, margin = 0) {
      const { W, H } = view, out = (test) => pts.every((p) => !p || test(p));
      return !(out((p) => p[0] < -margin) || out((p) => p[0] > W + margin) || out((p) => p[1] < -margin) || out((p) => p[1] > H + margin));
    },
    /**
     * How much of the fine drawing to show at so many pixels per metre: none from afar, all of it from close by,
     * and fading in between, so that nothing jumps while zooming.
     */
    fine: (px, from = 1, to = 2) => (state.detail ? Math.max(0, Math.min(1, (px - from) / (to - from))) : 0),
    /** Runs a drawing at some strength. */
    faded(alpha, draw) { if (alpha <= 0) return; const was = ctx.globalAlpha; ctx.globalAlpha = was * alpha; draw(); ctx.globalAlpha = was; },
    faces: (normal, x, y) => normal[0] * (eye[0] - x) + normal[1] * (eye[1] - y) > 0,
    // Sorted by how far it stands from the camera, not by how deep it is in the picture: only that puts bays that
    // stand side by side in the right order, so that one does not show through the roof of the next.
    stand: (x, y, draw) => items.push({ d: Math.hypot(x - eye[0], y - eye[1]), draw }),
    /** An upright box: its corners on the ground, from height z0 to z1. */
    box(corners, z0, z1, color, top = color, stroke = 'rgba(0,0,0,0.3)', dark = null) {
      const lo = corners.map((p) => point(p[0], p[1], z0)), hi = corners.map((p) => point(p[0], p[1], z1));
      if (lo.includes(null) || hi.includes(null)) return;
      lo.forEach((p, i) => { const j = (i + 1) % lo.length; fill(ctx, [p, lo[j], hi[j], hi[i]], dark && i % 2 ? dark : color); });
      fill(ctx, hi, top, stroke, 0.5);
    },
    /** The shadow of something `height` tall on this footprint: the footprint, swept away from the sun. */
    cast(corners, height) {
      const a = corners.map((p) => point(p[0], p[1], 0)), b = corners.map((p) => point(p[0] + height * SHADOW[0], p[1] + height * SHADOW[1], 0));
      if (a.includes(null) || b.includes(null)) return;
      fill(shade, b, '#000');
      a.forEach((p, i) => { const j = (i + 1) % a.length; fill(shade, [p, a[j], b[j], b[i]], '#000'); });
    },
    castRound(x, y, r) {
      const p = point(x + r * 0.9, y + r * 0.7, 0);
      if (!p) return;
      const rx = view.F * r / p[2];
      shade.beginPath(); shade.ellipse(p[0], p[1], rx, rx * 0.55, 0, 0, Math.PI * 2); shade.fillStyle = '#000'; shade.fill();
    },
    finish() {
      ctx.globalAlpha = state.pal.shadow; ctx.drawImage(shade.canvas, 0, 0, view.W, view.H); ctx.globalAlpha = 1;
      items.sort((p, q) => q.d - p.d).forEach((it) => it.draw());
    }
  };
}
