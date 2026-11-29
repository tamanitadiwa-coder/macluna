// Ambient particle field in three depth layers:
//   0 far  — tiny, dim, slow, barely parallaxed
//   1 mid  — the main field; some carry halos; reacts most to the stream
//   2 near — large out-of-focus discs drawn in front of everything
// All state lives in typed arrays; layers occupy contiguous index ranges.

import { COL } from './config.js';

const LAYERS = [
  { share: 0.55, core: [0.35, 0.9], alpha: [0.25, 0.6], speed: [2, 6], parallax: 0.008, react: 0.55 },
  { share: 0.38, core: [0.7, 1.7], alpha: [0.5, 1.0], speed: [5, 12], parallax: 0.02, react: 1.0 },
  { share: 0.07, core: [5, 14], alpha: [0.05, 0.13], speed: [9, 18], parallax: 0.05, react: 0.2 },
];

const rand = (a, b) => a + Math.random() * (b - a);

function pickColor(layer) {
  const r = Math.random();
  if (layer === 2) return r < 0.6 ? COL.CYAN : r < 0.9 ? COL.ICE : COL.VIOLET;
  if (r < 0.62) return COL.CYAN;
  if (r < 0.88) return COL.ICE;
  if (r < 0.94) return COL.VIOLET;
  if (r < 0.975) return COL.MAGENTA;
  return COL.AMBER;
}

export class ParticleField {
  constructor(capacity = 420) {
    this.cap = capacity;
    const f = () => new Float32Array(capacity);
    this.x = f(); this.y = f();
    this.vx = f(); this.vy = f();
    this.ox = f(); this.oy = f();     // reaction offset
    this.ovx = f(); this.ovy = f();   // reaction offset velocity
    this.core = f(); this.alpha = f();
    this.sens = f(); this.rr = f();
    this.excite = f(); this.cd = f();
    this.twF = f(); this.twP = f(); this.ph = f();
    this.col = new Uint8Array(capacity);
    this.halo = new Uint8Array(capacity);
    this.count = 0;
    this.ranges = [0, 0, 0, 0]; // layer start indices + end
    this.w = 1;
    this.h = 1;
  }

  init(w, h) {
    this.w = w;
    this.h = h;
    const n = Math.max(180, Math.min(this.cap, Math.round((w * h) / 1050)));
    this.count = n;
    let start = 0;
    for (let L = 0; L < 3; L++) {
      const end = L === 2 ? n : start + Math.round(n * LAYERS[L].share);
      this.ranges[L] = start;
      for (let i = start; i < end; i++) this.spawn(i, L);
      start = end;
    }
    this.ranges[3] = n;
  }

  spawn(i, L) {
    const P = LAYERS[L];
    this.x[i] = Math.random() * this.w;
    this.y[i] = Math.random() * this.h;
    // A shared slow upward current with individual variation.
    const ang = -Math.PI / 2 + rand(-0.9, 0.9);
    const sp = rand(P.speed[0], P.speed[1]);
    this.vx[i] = Math.cos(ang) * sp;
    this.vy[i] = Math.sin(ang) * sp;
    this.ox[i] = this.oy[i] = this.ovx[i] = this.ovy[i] = 0;
    this.col[i] = pickColor(L);
    this.halo[i] = L === 1 && Math.random() < 0.26 ? 1 : 0;
    this.core[i] = rand(P.core[0], P.core[1]) * (this.halo[i] ? 1.45 : 1);
    this.alpha[i] = rand(P.alpha[0], P.alpha[1]);
    // Not every particle reacts the same: some are almost inert.
    this.sens[i] = Math.random() < 0.22 ? Math.random() * 0.12 : rand(0.35, 1);
    this.rr[i] = rand(0.65, 1.4);
    this.excite[i] = 0;
    this.cd[i] = 0;
    this.twF[i] = rand(0.25, 1.6);
    this.twP[i] = Math.random() * 6.283;
    this.ph[i] = Math.random() * 6.283;
  }

  rescale(sx, sy, w, h) {
    this.w = w;
    this.h = h;
    for (let i = 0; i < this.count; i++) { this.x[i] *= sx; this.y[i] *= sy; }
  }

  layerOf(i) {
    return i < this.ranges[1] ? 0 : i < this.ranges[2] ? 1 : 2;
  }

  // sX/sY/sW: stream sample points and their influence weights.
  update(dt, t, S, sX, sY, sW, ns, ripples, strength) {
    const w = this.w;
    const h = this.h;
    const pad = 40;
    const spring = 10 * dt;
    const damp = Math.exp(-3.6 * dt);
    const decay = Math.exp(-1.9 * dt);
    const R0 = 66 * S;
    const push = 820 * S * dt * strength;

    for (let L = 0; L < 3; L++) {
      const react = LAYERS[L].react;
      const wob = 3 + L * 3;
      const end = this.ranges[L + 1];
      for (let i = this.ranges[L]; i < end; i++) {
        // Drift with a slow individual sway.
        let x = this.x[i] + (this.vx[i] + Math.sin(t * 0.21 + this.ph[i]) * wob) * dt;
        let y = this.y[i] + (this.vy[i] + Math.cos(t * 0.17 + this.ph[i] * 1.3) * wob * 0.6) * dt;
        if (y < -pad) { y += h + pad * 2; x = Math.random() * w; }
        else if (y > h + pad) y -= h + pad * 2;
        if (x < -pad) x += w + pad * 2;
        else if (x > w + pad) x -= w + pad * 2;
        this.x[i] = x;
        this.y[i] = y;

        // Reaction to the stream.
        const s = this.sens[i] * react;
        if (s > 0.01 && ns > 0) {
          const px = x + this.ox[i];
          const py = y + this.oy[i];
          const R = R0 * this.rr[i];
          let best = R * R;
          let bk = -1;
          for (let k = 0; k < ns; k++) {
            const dx = px - sX[k];
            const dy = py - sY[k];
            const d2 = dx * dx + dy * dy;
            if (d2 < best) { best = d2; bk = k; }
          }
          if (bk >= 0) {
            const d = Math.sqrt(best) + 0.001;
            let f = 1 - d / R;
            f = f * f * s * sW[bk];
            const ex = f * 1.8 * strength;
            if (ex > this.excite[i]) this.excite[i] = ex > 1 ? 1 : ex;
            this.ovx[i] += ((px - sX[bk]) / d) * f * push;
            this.ovy[i] += ((py - sY[bk]) / d) * f * push;
            // Halo particles answer with a soft ring.
            if (this.halo[i] && this.excite[i] > 0.45 && this.cd[i] <= 0) {
              ripples.spawn(px, py, this.col[i], (26 + 18 * this.excite[i]) * S, 0.32, 1.5);
              this.cd[i] = 2.2;
            }
          }
        }

        // Spring the offset back home.
        this.ovx[i] = (this.ovx[i] - this.ox[i] * spring) * damp;
        this.ovy[i] = (this.ovy[i] - this.oy[i] * spring) * damp;
        this.ox[i] += this.ovx[i] * dt;
        this.oy[i] += this.ovy[i] * dt;
        this.excite[i] *= decay;
        if (this.cd[i] > 0) this.cd[i] -= dt;
      }
    }
  }

  // Draw one layer. camX/camY is the smoothed camera offset for parallax.
  draw(ctx, L, sprites, camX, camY, t) {
    const par = LAYERS[L].parallax;
    const offX = -camX * par;
    const offY = -camY * par;
    const w = this.w;
    const h = this.h;
    const end = this.ranges[L + 1];
    const dot = sprites.dot;
    const soft = sprites.soft;
    const bokeh = sprites.bokeh;

    for (let i = this.ranges[L]; i < end; i++) {
      const e = this.excite[i];
      const tw = 0.7 + 0.3 * Math.sin(t * this.twF[i] + this.twP[i]);
      let a = this.alpha[i] * tw * (1 + e * 1.7);
      if (a > 1) a = 1;
      const core = this.core[i] * (1 + e * 0.55);
      const x = this.x[i] + this.ox[i] + offX;
      const y = this.y[i] + this.oy[i] + offY;
      let D;
      if (L === 2) {
        D = core * 2;
        if (x < -D || x > w + D || y < -D || y > h + D) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(bokeh[this.col[i]], x - D / 2, y - D / 2, D, D);
        continue;
      }
      D = core * 20;
      if (x < -D || x > w + D || y < -D || y > h + D) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(dot[this.col[i]], x - D / 2, y - D / 2, D, D);
      if (this.halo[i]) {
        const H = core * 16 * (1 + e * 0.6);
        ctx.globalAlpha = a * (0.24 + e * 0.3);
        ctx.drawImage(soft[this.col[i]], x - H / 2, y - H / 2, H, H);
      }
    }
    ctx.globalAlpha = 1;
  }
}
