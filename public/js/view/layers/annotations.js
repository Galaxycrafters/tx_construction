// What is written over the model: the names of things that are not tracked, and a compass.
export const annotations = ({ site: { labels } }) => ({
  id: 'annotations', name: 'Names and compass',
  overlay(f) {
    const { ctx, pal, W, H } = f, taken = [];
    ctx.font = '500 11.5px Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
    for (const l of labels) {
      const p = f.point(l.at[0], l.at[1], l.height);
      if (!p || p[0] < 40 || p[0] > W - 40 || p[1] < 14 || p[1] > H - 60 || f.scale(p[2]) < (l.far ? 0.07 : 0.2)) continue;
      const half = ctx.measureText(l.text).width / 2 + 6;
      if (taken.some((t) => Math.abs(t.x - p[0]) < t.half + half && Math.abs(t.y - p[1]) < 16)) continue;
      taken.push({ x: p[0], y: p[1], half });
      ctx.lineWidth = 3; ctx.strokeStyle = pal.halo; ctx.strokeText(l.text, p[0], p[1] - 4);
      ctx.fillStyle = pal.label; ctx.fillText(l.text, p[0], p[1] - 4);
    }
    compass(ctx, W - 36, 36, f.camera.az, pal.compass);
  }
});

function compass(ctx, x, y, az, [face, rim, needle]) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fillStyle = face; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = rim; ctx.stroke();
  ctx.rotate(-(az + Math.PI));
  ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(6, 8); ctx.lineTo(0, 3); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fillStyle = needle; ctx.fill();
  ctx.restore();
}
