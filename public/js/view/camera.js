// The camera orbits a point on the ground: tx, ty is that point, az the compass bearing from it to the camera
// and el the camera's height angle (both in radians), dist the metres between them.
const RAD = Math.PI / 180;
const LIMITS = { el: [0.16, 1.5], dist: [140, 9000] };
const HALF_VIEW = 0.3153;    // half the height of the view, at a distance of 1
const NEAR = 2;              // nothing closer than this many metres is drawn
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));

/** The camera for 'site' or a structure's id, as the data files describe it. */
export function presetCamera(dataset, view, aspect = 2) {
  const s = dataset.structure(view), c = s ? s.camera : dataset.site.camera, [tx, ty] = c.target || s.center;
  // on a narrow screen, step back until as much fits across as on a wide one
  const back = Math.max(1, 1.5 / aspect);
  return { tx, ty, az: c.bearing * RAD, el: c.elevation * RAD, dist: clamp(c.distance * back, LIMITS.dist) };
}

export const zoomed = (c, f) => ({ ...c, dist: clamp(c.dist * f, LIMITS.dist) });
export const turned = (c, az, el) => ({ ...c, az: c.az + az, el: clamp(c.el + el, LIMITS.el) });
/** Slides the point the camera looks at by so many pixels on screen. */
export function slid(c, dx, dy, height) {
  const m = c.dist / (height / 2 / HALF_VIEW), sa = Math.sin(c.az), ca = Math.cos(c.az), up = dy * m / Math.max(0.35, Math.sin(c.el));
  return { ...c, tx: c.tx + dx * m * ca - up * sa, ty: c.ty - dx * m * sa - up * ca };
}
/** Between two cameras, the short way round. u runs from 0 to 1. */
export function between(a, b, u) {
  const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2, turn = Math.PI * 2;
  let da = (b.az - a.az) % turn;
  if (da > Math.PI) da -= turn;
  if (da < -Math.PI) da += turn;
  return { tx: a.tx + (b.tx - a.tx) * e, ty: a.ty + (b.ty - a.ty) * e, az: a.az + da * e, el: a.el + (b.el - a.el) * e, dist: a.dist * (b.dist / a.dist) ** e };
}

/** What the camera sees: functions from metres on the site to pixels on a screen of W by H. */
export function project(c, W, H) {
  const ce = Math.cos(c.el), se = Math.sin(c.el), sa = Math.sin(c.az), ca = Math.cos(c.az);
  const eye = [c.tx + c.dist * ce * sa, c.ty + c.dist * ce * ca, c.dist * se];
  const F = H / 2 / HALF_VIEW, cx = W / 2, cy = (H - 36) / 2;
  // right, up and away, in metres as seen from the camera
  const seen = (x, y, z) => { const dx = x - eye[0], dy = y - eye[1], dz = z - eye[2]; return [-dx * ca + dy * sa, -dx * sa * se - dy * ca * se + dz * ce, -dx * ce * sa - dy * ce * ca - dz * se]; };
  const screen = (q) => [cx + F * q[0] / q[2], cy - F * q[1] / q[2], q[2]];
  const cut = (a, b) => { const t = (NEAR - a[2]) / (b[2] - a[2]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]; };
  return {
    W, H, F, eye, seen, screen,
    /** One point as [x, y, distance], or null when it is behind the camera. */
    point: (x, y, z) => { const q = seen(x, y, z); return q[2] > NEAR ? screen(q) : null; },
    /** A polygon, cut off where it passes the camera. null when all of it is behind. */
    polygon(pts) {
      const out = [];
      let a = seen(...pts[pts.length - 1]);
      for (const p of pts) {
        const b = seen(...p);
        if ((a[2] >= NEAR) !== (b[2] >= NEAR)) out.push(screen(cut(a, b)));
        if (b[2] >= NEAR) out.push(screen(b));
        a = b;
      }
      return out.length > 2 ? out : null;
    },
    /** A line between two points on the ground, cut off the same way. */
    line(x0, y0, x1, y1) {
      let a = seen(x0, y0, 0), b = seen(x1, y1, 0);
      if (a[2] < NEAR && b[2] < NEAR) return null;
      if (a[2] < NEAR) a = cut(a, b);
      if (b[2] < NEAR) b = cut(b, a);
      return [screen(a), screen(b)];
    }
  };
}
