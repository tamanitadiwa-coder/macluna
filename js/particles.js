// Ambient dust: a sparse, dim field of neutral-blue specks in two depth
// layers. It gives the arena depth and gently parts as the stream passes,
// but carries no colour — colour belongs to gameplay.
// All state lives in typed arrays; layers occupy contiguous index ranges.

import { COL } from './config.js';

const LAYERS = [
  { share: 0.68, core: [0.3, 0.65], alpha: [0.1, 0.28], speed: [1.5, 4], parallax: 0.006, react: 0.4 },
  { share: 0.32, core: [0.45, 0.95], alpha: [0.16, 0.4], speed: [3, 7], parallax: 0.016, react: 0.8 },
];

const rand = (a, b) => a + Math.random() * (b - a);

export class ParticleField {
  constructor(capacity = 160) {
    this.cap = capacity;
    const f = () => new Float32Array(capacity);
    this.x = f(); this.y = f();
    this.vx = f(); this.vy = f();
    this.ox = f(); this.oy = f();
    this.ovx = f(); this.ovy = f();
    this.core = f(); this.alpha = f();
    this.sens = f();
    this.twF = f(); this.twP = f(); this.ph = f();
    this.col = new Uint8Array(capacity);
    this.count = 0;
    this.ranges = [0, 0, 0];
    this.w = 1;
    this.h = 1;
  }

  init(w, h) {
    this.w = w;
    this.h = h;
    const n = Math.max(50, Math.min(this.cap, Math.round((w * h) / 5200)));
    this.count = n;
    const split = Math.round(n * LAYERS[0].share);
    this.ranges[0] = 0;
    this.ranges[1] = split;
    this.ranges[2] = n;
    for (let i = 0; i < n; i++) this.spawn(i, i < split ? 0 : 1);
  }

  spawn(i, L) {
    const P = LAYERS[L];
    this.x[i] = Math.random() * this.w;
    this.y[i] = Math.random() * this.h;
    const ang = -Math.PI / 2 + rand(-0.8, 0.8);
    const sp = rand(P.speed[0], P.speed[1]);
    this.vx[i] = Math.cos(ang) * sp;
    this.vy[i] = Math.sin(ang) * sp;
    this.ox[i] = this.oy[i] = this.ovx[i] = this.ovy[i] = 0;
    this.col[i] = Math.random() < 0.72 ? COL.ICE : COL.CYAN;
    this.core[i] = rand(P.core[0], P.core[1]);
    this.alpha[i] = rand(P.alpha[0], P.alpha[1]);
    this.sens[i] = Math.random() < 0.3 ? 0 : rand(0.4, 1);
    this.twF[i] = rand(0.2, 0.9);
    this.twP[i] = Math.random() * 6.283;
    this.ph[i] = Math.random() * 6.283;
  }

  rescale(sx, sy, w, h) {
    this.w = w;
    this.h = h;
    for (let i = 0; i < this.count; i++) { this.x[i] *= sx; this.y[i] *= sy; }
  }

  update(dt, t, S, sX, sY, ns) {
    const w = this.w, h = this.h, pad = 20;
    const spring = 9 * dt;
    const damp = Math.exp(-3.6 * dt);
    const R = 52 * S;
    const R2 = R * R;
    const push = 420 * S * dt;

    for (let L = 0; L < 2; L++) {
      const react = LAYERS[L].react;
      const end = this.ranges[L + 1];
      for (let i = this.ranges[L]; i < end; i++) {
        let x = this.x[i] + (this.vx[i] + Math.sin(t * 0.19 + this.ph[i]) * 2.5) * dt;
        let y = this.y[i] + this.vy[i] * dt;
        if (y < -pad) { y += h + pad * 2; x = Math.random() * w; }
        else if (y > h + pad) y -= h + pad * 2;
        if (x < -pad) x += w + pad * 2;
        else if (x > w + pad) x -= w + pad * 2;
        this.x[i] = x;
        this.y[i] = y;

        const s = this.sens[i] * react;
        if (s > 0 && ns > 0) {
          const px = x + this.ox[i];
          const py = y + this.oy[i];
          let best = R2, bk = -1;
          for (let k = 0; k < ns; k++) {
            const dx = px - sX[k], dy = py - sY[k];
            const d2 = dx * dx + dy * dy;
            if (d2 < best) { best = d2; bk = k; }
          }
          if (bk >= 0) {
            const d = Math.sqrt(best) + 0.001;
            const f = (1 - d / R) * (1 - d / R) * s;
            this.ovx[i] += ((px - sX[bk]) / d) * f * push;
            this.ovy[i] += ((py - sY[bk]) / d) * f * push;
          }
        }
        this.ovx[i] = (this.ovx[i] - this.ox[i] * spring) * damp;
        this.ovy[i] = (this.ovy[i] - this.oy[i] * spring) * damp;
        this.ox[i] += this.ovx[i] * dt;
        this.oy[i] += this.ovy[i] * dt;
      }
    }
  }

  // Additive. camX/camY is the smoothed camera offset for parallax.
  draw(ctx, sprites, camX, camY, t) {
    const dot = sprites.dot;
    const w = this.w, h = this.h;
    for (let L = 0; L < 2; L++) {
      const par = LAYERS[L].parallax;
      const offX = -camX * par, offY = -camY * par;
      const end = this.ranges[L + 1];
      for (let i = this.ranges[L]; i < end; i++) {
        const x = this.x[i] + this.ox[i] + offX;
        const y = this.y[i] + this.oy[i] + offY;
        const D = this.core[i] * 16;
        if (x < -D || x > w + D || y < -D || y > h + D) continue;
        ctx.globalAlpha = this.alpha[i] * (0.8 + 0.2 * Math.sin(t * this.twF[i] + this.twP[i]));
        ctx.drawImage(dot[this.col[i]], x - D / 2, y - D / 2, D, D);
      }
    }
    ctx.globalAlpha = 1;
  }
}
