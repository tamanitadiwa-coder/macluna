// The liquid-light stream.
//
// Motion model
//   • The head is a point with velocity. While touching, velocity eases toward
//     a spring-like pull to the finger, so it flows rather than snaps.
//   • On release the velocity is kept: the stream glides on, eases from fling
//     speed down to a calm cruise, and wanders in organic curves. Soft walls
//     steer and brake it before it ever reaches the screen edge.
//   • Because velocity is continuous in every state, grabbing it again
//     redirects smoothly — no jumps, no teleporting.
//
// Body model
//   • The head lays down points at fixed spacing. Points age and drain away,
//     so a still stream pools into a glowing bead, a fast one stretches out.
//   • Each frame the body relaxes (neighbour smoothing) and older points drift
//     in a faint flow field: the shape keeps settling like liquid instead of
//     tracing a rigid path like a snake.
//   • Rendering resamples the points with Catmull-Rom splines, adds a
//     travelling undulation and a breathing width, then draws stacked glow.

import { STREAM as P, COL } from './config.js';

const SUB = 3;      // spline subdivisions per stored segment
const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export class Stream {
  constructor() {
    const N = P.maxPoints;
    this.px = new Float32Array(N);
    this.py = new Float32Array(N);
    this.pt = new Float32Array(N);
    this.n = 0;

    const R = N * SUB + 2;
    this.rx = new Float32Array(R);
    this.ry = new Float32Array(R);
    this.rnx = new Float32Array(R);
    this.rny = new Float32Array(R);
    this.rs = new Float32Array(R);
    this.rw = new Float32Array(R);
    this.ra = new Float32Array(R);
    this.m = 0;
    this.len = 0;

    this.hx = 0; this.hy = 0;
    this.vx = 0; this.vy = 0;
    this.dirX = 1; this.dirY = 0;
    this.speed = 0;
    this.energy = 0;          // smoothed 0..1 speed
    this.width = P.width;     // current head half-width (px)
    this.touching = false;
    this.tx = 0; this.ty = 0;

    this.w = 1; this.h = 1; this.S = 1;
    this.maxLen = 300;
    this.topInset = 70;
    this.seed = Math.random() * 100;
  }

  setBounds(w, h, S, topInset, bottomInset) {
    this.w = w;
    this.h = h;
    this.S = S;
    this.topInset = topInset;
    this.bottomInset = bottomInset;
    this.maxLen = Math.max(180, Math.min(560, Math.min(w, h) * P.lengthFactor));
  }

  reset(t) {
    this.hx = this.w * 0.32;
    this.hy = this.h * 0.62;
    const a = -0.55;
    const sp = P.cruise * this.S * 1.6;
    this.vx = Math.cos(a) * sp;
    this.vy = Math.sin(a) * sp;
    this.dirX = Math.cos(a);
    this.dirY = Math.sin(a);
    this.px[0] = this.hx;
    this.py[0] = this.hy;
    this.pt[0] = t;
    this.n = 1;
  }

  rescale(sx, sy) {
    this.hx *= sx; this.hy *= sy;
    this.tx *= sx; this.ty *= sy;
    for (let i = 0; i < this.n; i++) { this.px[i] *= sx; this.py[i] *= sy; }
  }

  press(x, y) { this.touching = true; this.tx = x; this.ty = y; }
  move(x, y) { this.tx = x; this.ty = y; }

  release() {
    if (!this.touching) return;
    this.touching = false;
    const max = P.releaseMax * this.S;
    const sp = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (sp > max) { this.vx *= max / sp; this.vy *= max / sp; }
  }

  update(dt, t) {
    const S = this.S, w = this.w, h = this.h;
    let vx = this.vx, vy = this.vy;

    if (this.touching) {
      const tx = this.tx < 0 ? 0 : this.tx > w ? w : this.tx;
      const ty = this.ty < 0 ? 0 : this.ty > h ? h : this.ty;
      let dvx = (tx - this.hx) * P.follow;
      let dvy = (ty - this.hy) * P.follow;
      const dm = Math.sqrt(dvx * dvx + dvy * dvy);
      const max = P.maxSpeed * S;
      if (dm > max) { dvx *= max / dm; dvy *= max / dm; }
      const k = 1 - Math.exp(-P.response * dt);
      vx += (dvx - vx) * k;
      vy += (dvy - vy) * k;
    } else {
      let sp = Math.sqrt(vx * vx + vy * vy);
      let ang = sp > 1e-3 ? Math.atan2(vy, vx) : Math.atan2(this.dirY, this.dirX);

      // Soft walls (the top keeps clear of the HUD).
      const mg = P.edgeMargin * Math.min(w, h);
      const top = mg + this.topInset;
      const bot = mg + this.bottomInset;
      const hx = this.hx, hy = this.hy;
      let wx = 0, wy = 0;
      if (hx < mg) wx += (mg - hx) / mg;
      else if (hx > w - mg) wx -= (hx - (w - mg)) / mg;
      if (hy < top) wy += (top - hy) / top;
      else if (hy > h - bot) wy -= (hy - (h - bot)) / bot;

      const near = wx !== 0 || wy !== 0;
      const cx = Math.cos(ang) + wx * P.wallSteer;
      const cy = Math.sin(ang) + wy * P.wallSteer;
      const diff = wrapAngle(Math.atan2(cy, cx) - ang);
      const turn = P.turnRate * (near ? 2.2 : 1) * dt;
      const wander = (Math.sin(t * 0.43 + this.seed) * 0.62 +
                      Math.sin(t * 0.97 + this.seed * 1.7) * 0.38) * P.wander;
      ang += diff * (turn > 1 ? 1 : turn) + wander * dt;

      // Ease from fling speed toward the calm cruise.
      sp += (P.cruise * S - sp) * (1 - Math.exp(-P.settle * dt));

      // Brake when heading into a wall, like liquid meeting a cushion.
      const into = -(wx * Math.cos(ang) + wy * Math.sin(ang));
      if (into > 0) sp *= Math.exp(-into * P.wallBrake * dt);

      vx = Math.cos(ang) * sp;
      vy = Math.sin(ang) * sp;
    }

    let hx = this.hx + vx * dt;
    let hy = this.hy + vy * dt;
    if (hx < 1) { hx = 1; if (vx < 0) vx *= -0.25; }
    else if (hx > w - 1) { hx = w - 1; if (vx > 0) vx *= -0.25; }
    if (hy < 1) { hy = 1; if (vy < 0) vy *= -0.25; }
    else if (hy > h - 1) { hy = h - 1; if (vy > 0) vy *= -0.25; }
    this.hx = hx; this.hy = hy;
    this.vx = vx; this.vy = vy;

    const sp = Math.sqrt(vx * vx + vy * vy);
    this.speed = sp;
    if (sp > P.cruise * S * 0.25) { this.dirX = vx / sp; this.dirY = vy / sp; }
    const target = Math.min(1, sp / (950 * S));
    this.energy += (target - this.energy) * (1 - Math.exp(-4 * dt));

    this.record(t);
    this.relax(dt, t);
    this.trim(t);
  }

  // p[0] is always the live head; p[1] is the most recent committed point.
  record(t) {
    const px = this.px, py = this.py, pt = this.pt, N = P.maxPoints;
    const hx = this.hx, hy = this.hy;
    px[0] = hx; py[0] = hy; pt[0] = t;
    if (this.n < 2) {
      px[1] = hx; py[1] = hy; pt[1] = t;
      this.n = 2;
      return;
    }
    const SP = P.spacing;
    for (let guard = 0; guard < 40; guard++) {
      const dx = hx - px[1];
      const dy = hy - py[1];
      const d2 = dx * dx + dy * dy;
      if (d2 < SP * SP) break;
      const d = Math.sqrt(d2);
      const nx = px[1] + (dx / d) * SP;
      const ny = py[1] + (dy / d) * SP;
      const cnt = this.n < N ? this.n : N - 1;
      px.copyWithin(2, 1, cnt);
      py.copyWithin(2, 1, cnt);
      pt.copyWithin(2, 1, cnt);
      px[1] = nx; py[1] = ny; pt[1] = t;
      this.n = cnt + 1;
    }
  }

  relax(dt, t) {
    const px = this.px, py = this.py, pt = this.pt, n = this.n;
    const k = 1 - Math.exp(-P.relax * dt);
    for (let i = 2; i < n - 1; i++) {
      px[i] += ((px[i - 1] + px[i + 1]) * 0.5 - px[i]) * k;
      py[i] += ((py[i - 1] + py[i + 1]) * 0.5 - py[i]) * k;
    }
    // Older light drifts on a faint current.
    const dk = P.drift * this.S * dt;
    for (let i = 2; i < n; i++) {
      let a = (t - pt[i]) * 0.9;
      if (a > 1) a = 1;
      const x = px[i], y = py[i];
      px[i] = x + Math.sin(y * 0.013 + t * 0.7) * dk * a;
      py[i] = y + Math.cos(x * 0.011 - t * 0.6) * dk * a;
    }
  }

  trim(t) {
    const px = this.px, py = this.py, pt = this.pt;
    let n = this.n;
    while (n > 2 && t - pt[n - 1] > P.life) n--;
    let L = 0;
    for (let i = 1; i < n; i++) {
      const dx = px[i] - px[i - 1];
      const dy = py[i] - py[i - 1];
      L += Math.sqrt(dx * dx + dy * dy);
      if (L > this.maxLen) { n = i + 1; break; }
    }
    this.n = n;
  }

  // Sample points for particle reactions; weight fades toward the tail.
  getSamples(outX, outY, outW, max) {
    const n = this.n;
    let c = 0;
    for (let i = 0; i < n && c < max; i += 3) {
      outX[c] = this.px[i];
      outY[c] = this.py[i];
      outW[c] = 1 - (i / n) * 0.7;
      c++;
    }
    return c;
  }

  build(t) {
    const n = this.n;
    if (n < 2) { this.m = 0; return; }
    const px = this.px, py = this.py;
    const rx = this.rx, ry = this.ry, rnx = this.rnx, rny = this.rny;
    const rs = this.rs, rw = this.rw, ra = this.ra;
    const S = this.S;

    // Catmull-Rom resample.
    let m = 0;
    for (let i = 0; i < n - 1; i++) {
      const i0 = i > 0 ? i - 1 : 0;
      const i3 = i + 2 < n ? i + 2 : n - 1;
      const x0 = px[i0], x1 = px[i], x2 = px[i + 1], x3 = px[i3];
      const y0 = py[i0], y1 = py[i], y2 = py[i + 1], y3 = py[i3];
      for (let j = 0; j < SUB; j++) {
        const s = j / SUB, s2 = s * s, s3 = s2 * s;
        rx[m] = 0.5 * (2 * x1 + (x2 - x0) * s + (2 * x0 - 5 * x1 + 4 * x2 - x3) * s2 + (3 * x1 - x0 - 3 * x2 + x3) * s3);
        ry[m] = 0.5 * (2 * y1 + (y2 - y0) * s + (2 * y0 - 5 * y1 + 4 * y2 - y3) * s2 + (3 * y1 - y0 - 3 * y2 + y3) * s3);
        m++;
      }
    }
    rx[m] = px[n - 1]; ry[m] = py[n - 1]; m++;

    // Arc length.
    rs[0] = 0;
    for (let i = 1; i < m; i++) {
      const dx = rx[i] - rx[i - 1], dy = ry[i] - ry[i - 1];
      rs[i] = rs[i - 1] + Math.sqrt(dx * dx + dy * dy);
    }
    const L = rs[m - 1] > 0.001 ? rs[m - 1] : 0.001;

    // Normals (left of the head→tail direction).
    let lnx = -this.dirY, lny = this.dirX;
    for (let i = 0; i < m; i++) {
      const a = i > 0 ? i - 1 : 0;
      const b = i < m - 1 ? i + 1 : m - 1;
      const tx = rx[b] - rx[a], ty = ry[b] - ry[a];
      const tl = Math.sqrt(tx * tx + ty * ty);
      if (tl > 1e-4) { lnx = -ty / tl; lny = tx / tl; }
      rnx[i] = lnx; rny[i] = lny;
    }

    // Living motion: travelling undulation + breathing width.
    const W = P.width * S * (1.08 - 0.2 * this.energy);
    this.width = W;
    const amp = P.wave * S * Math.min(1, L / (120 * S));
    const k1 = 0.032 / S, k2 = 0.071 / S, k3 = 0.05 / S;
    for (let i = 0; i < m; i++) {
      const s = rs[i];
      const u = s / L;
      const inv = 1 - u;
      const off = amp * u * (Math.sin(t * 2.3 - s * k1) + 0.45 * Math.sin(t * 3.9 - s * k2 + 1.3));
      rx[i] += rnx[i] * off;
      ry[i] += rny[i] * off;
      rw[i] = W * Math.pow(inv, 0.85) * (0.86 + 0.14 * Math.sin(t * 4.2 - s * k3));
      ra[i] = Math.pow(inv, 1.35);
    }
    this.m = m;
    this.len = L;
  }

  // Filled ribbon with a rounded head. widthScale scales the profile;
  // fade (0..1) additionally thins it toward the tail.
  ribbonPath(ctx, widthScale, fade) {
    const m = this.m;
    const rx = this.rx, ry = this.ry, rnx = this.rnx, rny = this.rny, rw = this.rw, ra = this.ra;
    const keep = 1 - fade;
    ctx.beginPath();
    // Left edge, tail → head.
    for (let i = m - 1; i >= 0; i--) {
      const hw = rw[i] * widthScale * (keep + fade * ra[i]);
      const x = rx[i] + rnx[i] * hw;
      const y = ry[i] + rny[i] * hw;
      if (i === m - 1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    // Rounded cap around the front of the head.
    const hw0 = rw[0] * widthScale;
    const nx = rnx[0], ny = rny[0];
    const fx = -ny, fy = nx; // forward = opposite of head→tail
    for (let k = 1; k < 8; k++) {
      const th = (k / 8) * Math.PI;
      const c = Math.cos(th), s = Math.sin(th);
      ctx.lineTo(rx[0] + hw0 * (c * nx + s * fx), ry[0] + hw0 * (c * ny + s * fy));
    }
    // Right edge, head → tail.
    for (let i = 0; i < m; i++) {
      const hw = rw[i] * widthScale * (keep + fade * ra[i]);
      ctx.lineTo(rx[i] - rnx[i] * hw, ry[i] - rny[i] * hw);
    }
    ctx.closePath();
  }

  // Call with globalCompositeOperation = 'lighter'.
  draw(ctx, t, sprites) {
    this.build(t);
    const m = this.m;
    if (m < 2) return;
    const rx = this.rx, ry = this.ry, rs = this.rs, rw = this.rw, ra = this.ra;
    const L = this.len;
    const S = this.S;
    const soft = sprites.soft;
    const e = this.energy;

    // 1. Volumetric glow: overlapping soft stamps, cyan cooling to violet.
    const gBase = 0.04 + 0.016 * e;
    for (let i = 0; i < m; i += 3) {
      const u = rs[i] / L;
      const a = ra[i];
      const D = rw[i] * P.glowSize + 12 * S;
      const hx = D / 2;
      ctx.globalAlpha = gBase * a * (1 - u * 0.55);
      ctx.drawImage(soft[COL.CYAN], rx[i] - hx, ry[i] - hx, D, D);
      if (u > 0.3) {
        ctx.globalAlpha = gBase * (u - 0.3) * 0.7 * (0.4 + a);
        ctx.drawImage(soft[COL.VIOLET], rx[i] - hx, ry[i] - hx, D, D);
      }
    }
    ctx.globalAlpha = 1;

    // 2. Body: nested ribbons, saturated cyan → ice → white-hot core.
    ctx.fillStyle = 'rgba(117,207,255,0.55)';
    this.ribbonPath(ctx, 1.0, 0.45);
    ctx.fill();
    ctx.fillStyle = 'rgba(169,223,255,0.4)';
    this.ribbonPath(ctx, 0.6, 0.7);
    ctx.fill();
    ctx.fillStyle = 'rgba(236,249,255,0.85)';
    this.ribbonPath(ctx, 0.22, 1);
    ctx.fill();

    // 3. Specular glint along one flank — reads as a liquid surface.
    const gl = Math.floor(m * 0.62);
    if (gl > 3) {
      ctx.beginPath();
      for (let i = 0; i < gl; i++) {
        const o = rw[i] * 0.62;
        const x = rx[i] + this.rnx[i] * o;
        const y = ry[i] + this.rny[i] * o;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 0.9;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // 4. Head: a breathing bead of light.
    const pulse = 1 + 0.07 * Math.sin(t * 5.1) + e * 0.12;
    const W = this.width;
    let D = W * 11 * pulse;
    ctx.globalAlpha = 0.42 + e * 0.15;
    ctx.drawImage(soft[COL.CYAN], rx[0] - D / 2, ry[0] - D / 2, D, D);
    D = W * 4.2 * pulse;
    ctx.globalAlpha = 0.55;
    ctx.drawImage(soft[COL.ICE], rx[0] - D / 2, ry[0] - D / 2, D, D);
    D = W * 15;
    ctx.globalAlpha = 0.85;
    ctx.drawImage(sprites.white, rx[0] - D / 2, ry[0] - D / 2, D, D);
    ctx.globalAlpha = 1;
  }
}
