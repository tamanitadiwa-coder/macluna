// Backdrop: a near-black plate with one faint deep-blue wash (dithered to
// avoid banding), the arena's hairline frame, quiet light cast by the
// stream, and a vignette. The heavy work happens only on resize.

import { COL } from './config.js';

export class Background {
  constructor(sprites) {
    this.sprites = sprites;
    this.base = document.createElement('canvas');
    this.vig = document.createElement('canvas');
    this.w = 1;
    this.h = 1;
    this.arena = { x: 0, y: 0, w: 1, h: 1 };
  }

  resize(w, h, arena) {
    this.w = w;
    this.h = h;
    this.arena = arena;
    const bw = Math.max(1, Math.round(w));
    const bh = Math.max(1, Math.round(h));
    const m = Math.max(bw, bh);

    const b = this.base;
    b.width = bw;
    b.height = bh;
    const x = b.getContext('2d', { willReadFrequently: true });
    const lg = x.createLinearGradient(0, 0, 0, bh);
    lg.addColorStop(0, '#010103');
    lg.addColorStop(0.5, '#04070E');
    lg.addColorStop(1, '#010103');
    x.fillStyle = lg;
    x.fillRect(0, 0, bw, bh);
    const rg = x.createRadialGradient(bw * 0.5, bh * 0.55, 0, bw * 0.5, bh * 0.55, m * 0.65);
    rg.addColorStop(0, 'rgba(10,20,40,0.55)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg;
    x.fillRect(0, 0, bw, bh);

    const img = x.getImageData(0, 0, bw, bh);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 3;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n * 1.2;
    }
    x.putImageData(img, 0, 0);

    const v = this.vig;
    v.width = bw;
    v.height = bh;
    const vx = v.getContext('2d');
    vx.save();
    vx.translate(bw / 2, bh / 2);
    vx.scale(bw / m, bh / m);
    const vg = vx.createRadialGradient(0, 0, m * 0.3, 0, 0, m * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.6)');
    vx.fillStyle = vg;
    vx.fillRect(-m, -m, m * 2, m * 2);
    vx.restore();
  }

  drawBase(ctx) {
    ctx.drawImage(this.base, 0, 0, this.w, this.h);
  }

  // The contained play area: a hairline, barely there.
  drawFrame(ctx) {
    const a = this.arena;
    const r = 18;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(169,223,255,0.075)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(a.x + 0.5, a.y + 0.5, a.w - 1, a.h - 1, r);
    else ctx.rect(a.x + 0.5, a.y + 0.5, a.w - 1, a.h - 1);
    ctx.stroke();
  }

  // Additive: the soft light the stream throws on its surroundings.
  drawStreamLight(ctx, hx, hy, charge) {
    const s = this.sprites.softLarge;
    const D = Math.min(this.w, this.h) * 0.85;
    ctx.globalAlpha = 0.03 + charge * 0.035;
    ctx.drawImage(s[COL.CYAN], hx - D / 2, hy - D / 2, D, D);
    ctx.globalAlpha = 1;
  }

  drawVignette(ctx) {
    ctx.drawImage(this.vig, 0, 0, this.w, this.h);
  }
}
