// Short-lived light effects, stored in fixed pools (no per-frame allocation).

import { PALETTE, COLOR_ORDER } from './config.js';

// ---------- Sparks: tiny motes shed by the stream ----------

export class Sparks {
  constructor(capacity = 220) {
    this.cap = capacity;
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.age = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.bright = new Float32Array(capacity);
    this.col = new Uint8Array(capacity);
    this.next = 0;
  }

  emit(x, y, vx, vy, col, size, life, bright) {
    const i = this.next;
    this.next = (i + 1) % this.cap;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.col[i] = col;
    this.size[i] = size;
    this.life[i] = life;
    this.age[i] = 0;
    this.bright[i] = bright;
  }

  update(dt, t) {
    const drag = Math.exp(-1.9 * dt);
    for (let i = 0; i < this.cap; i++) {
      if (this.age[i] >= this.life[i]) continue;
      this.age[i] += dt;
      // Gentle curl so motes float instead of flying straight.
      const cx = Math.sin(this.y[i] * 0.02 + t * 1.3) * 9;
      const cy = Math.cos(this.x[i] * 0.02 - t * 1.1) * 9;
      this.vx[i] = this.vx[i] * drag + cx * dt;
      this.vy[i] = this.vy[i] * drag + cy * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
    }
  }

  draw(ctx, sprites) {
    const dot = sprites.dot;
    for (let i = 0; i < this.cap; i++) {
      const life = this.life[i];
      const age = this.age[i];
      if (age >= life) continue;
      const p = age / life;
      // Quick fade-in, long fade-out.
      const env = p < 0.12 ? p / 0.12 : Math.pow(1 - (p - 0.12) / 0.88, 1.6);
      const D = this.size[i] * 20 * (1 - p * 0.35);
      ctx.globalAlpha = env * this.bright[i];
      ctx.drawImage(dot[this.col[i]], this.x[i] - D / 2, this.y[i] - D / 2, D, D);
    }
    ctx.globalAlpha = 1;
  }
}

// ---------- Ripples: faint rings when light is disturbed ----------

const RING_COLORS = COLOR_ORDER.map((k) => PALETTE[k]);

export class Ripples {
  constructor(capacity = 18) {
    this.cap = capacity;
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.age = new Float32Array(capacity).fill(1);
    this.life = new Float32Array(capacity).fill(1);
    this.r = new Float32Array(capacity);
    this.a = new Float32Array(capacity);
    this.col = new Uint8Array(capacity);
    this.next = 0;
  }

  spawn(x, y, col, radius, alpha, life) {
    const i = this.next;
    this.next = (i + 1) % this.cap;
    this.x[i] = x;
    this.y[i] = y;
    this.col[i] = col;
    this.r[i] = radius;
    this.a[i] = alpha;
    this.life[i] = life;
    this.age[i] = 0;
  }

  rescale(sx, sy) {
    for (let i = 0; i < this.cap; i++) { this.x[i] *= sx; this.y[i] *= sy; }
  }

  update(dt) {
    for (let i = 0; i < this.cap; i++) {
      if (this.age[i] < this.life[i]) this.age[i] += dt;
    }
  }

  draw(ctx) {
    for (let i = 0; i < this.cap; i++) {
      const life = this.life[i];
      const age = this.age[i];
      if (age >= life) continue;
      const p = age / life;
      const e = 1 - Math.pow(1 - p, 3); // ease-out expansion
      const r = 2 + this.r[i] * e;
      ctx.globalAlpha = this.a[i] * (1 - p) * (1 - p);
      ctx.strokeStyle = RING_COLORS[this.col[i]];
      ctx.lineWidth = 0.6 + 1.1 * (1 - p);
      ctx.beginPath();
      ctx.arc(this.x[i], this.y[i], r, 0, 6.2832);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
