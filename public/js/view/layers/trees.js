export const trees = ({ site: { layers: { trees: list } } }) => ({
  id: 'trees', name: 'Trees',
  draw(f) {
    const { ctx, pal } = f;
    for (let i = 0; i < list.length; i += 3) {
      const x = list[i], y = list[i + 1], r = list[i + 2], c = f.point(x, y, r);
      if (!c || c[2] < 4) continue;
      f.castRound(x, y, r);
      const px = r * f.scale(c[2]);
      if (c[0] < -20 || c[0] > f.W + 20 || c[1] < -20 || c[1] > f.H + 20) continue;
      f.stand(x, y, r, () => {
        if (px < 0.9) { ctx.fillStyle = pal.tree[1]; ctx.fillRect(c[0] - 0.7, c[1] - 0.7, 1.5, 1.5); return; }
        disc(ctx, c[0], c[1], px, pal.tree[i % 2]);
        disc(ctx, c[0] - px * 0.25, c[1] - px * 0.28, px * 0.62, pal.tree[2 + (i % 2)]);
      });
    }
  }
});

const disc = (ctx, x, y, r, color) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); };
