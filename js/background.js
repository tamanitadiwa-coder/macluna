// Atmospheric backdrop: a cached gradient plate (with dither to stop
// banding), slow drifting nebula light, light cast by the stream, and a
// cached vignette. The heavy work happens only on resize.

import { COL } from './config.js';

function radialWash(x, cx, cy, r, inner) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, x.canvas.width, x.canvas.height);
}

export class Background {
  constructor(sprites) {
    this.sprites = sprites;
    this.base = document.createElement('canvas');
    this.vig = document.createElement('canvas');
    this.w = 1;
    this.h = 1;
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
    const bw = Math.max(1, Math.round(w));
    const bh = Math.max(1, Math.round(h));
    const m = Math.max(bw, bh);

    // Base plate: black → midnight → black, with three faint light washes.
    const b = this.base;
    b.width = bw;
    b.height = bh;
    const x = b.getContext('2d', { willReadFrequently: true });
    const lg = x.createLinearGradient(0, 0, 0, bh);
    lg.addColorStop(0, '#03050a');
    lg.addColorStop(0.42, '#080D18');
    lg.addColorStop(0.78, '#05080f');
    lg.addColorStop(1, '#010204');
    x.fillStyle = lg;
    x.fillRect(0, 0, bw, bh);
    radialWash(x, bw * 0.5, bh * 0.6, m * 0.72, 'rgba(14,34,66,0.45)');
    radialWash(x, bw * 0.9, bh * 0.1, m * 0.55, 'rgba(64,48,122,0.12)');
    radialWash(x, bw * 0.05, bh * 0.92, m * 0.6, 'rgba(18,74,112,0.11)');

    // Fine dither: removes gradient banding on 8-bit displays.
    const img = x.getImageData(0, 0, bw, bh);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 3.4;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n * 1.2;
    }
    x.putImageData(img, 0, 0);

    // Vignette, elliptical to the screen's aspect.
    const v = this.vig;
    v.width = bw;
    v.height = bh;
    const vx = v.getContext('2d');
    vx.save();
    vx.translate(bw / 2, bh / 2);
    vx.scale(bw / m, bh / m);
    const vg = vx.createRadialGradient(0, 0, m * 0.28, 0, 0, m * 0.74);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.6, 'rgba(0,0,0,0.28)');
    vg.addColorStop(1, 'rgba(0,0,0,0.78)');
    vx.fillStyle = vg;
    vx.fillRect(-m, -m, m * 2, m * 2);
    vx.restore();
  }

  drawBase(ctx) {
    ctx.drawImage(this.base, 0, 0, this.w, this.h);
  }

  // Additive layer: call with globalCompositeOperation = 'lighter'.
  drawAmbient(ctx, t, hx, hy, energy) {
    const s = this.sprites.softLarge;
    const w = this.w;
    const h = this.h;
    const m = Math.max(w, h);

    // Two slow nebula lights on long Lissajous paths.
    let D = m * 1.15;
    ctx.globalAlpha = 0.07;
    ctx.drawImage(s[COL.VIOLET],
      w * (0.72 + 0.16 * Math.sin(t * 0.031)) - D / 2,
      h * (0.22 + 0.1 * Math.sin(t * 0.023 + 1.1)) - D / 2, D, D);
    D = m * 1.05;
    ctx.globalAlpha = 0.075;
    ctx.drawImage(s[COL.CYAN],
      w * (0.26 + 0.14 * Math.sin(t * 0.027 + 2.4)) - D / 2,
      h * (0.74 + 0.08 * Math.sin(t * 0.035 + 0.3)) - D / 2, D, D);

    // Light the stream casts into the environment.
    D = Math.min(w, h) * (1.05 + energy * 0.25);
    ctx.globalAlpha = 0.085 + energy * 0.06;
    ctx.drawImage(s[COL.CYAN], hx - D / 2, hy - D / 2, D, D);
    D *= 0.42;
    ctx.globalAlpha = 0.06 + energy * 0.05;
    ctx.drawImage(s[COL.ICE], hx - D / 2, hy - D / 2, D, D);
    ctx.globalAlpha = 1;
  }

  drawVignette(ctx) {
    ctx.drawImage(this.vig, 0, 0, this.w, this.h);
  }
}
