// MACLUNA game rules for the first playable milestone.
//
//  • The stream is cyan. Cyan motes are collected when the stream's head
//    passes within (stream half-width + mote radius + collectMargin).
//  • Each collected mote adds energy by size. Energy is stored up to
//    chargesMax pulses.
//  • A pulse costs `cost` energy and expands from the stream head to a fixed
//    radius. Every wrong-colour mote the front reaches turns cyan, once per
//    pulse, and can then be collected.
//  • Wrong colours never harm the player; the stream just nudges them aside.
//  • Clearing every mote completes the level.
//  • Fairness: if no cyan is left, energy is short of a pulse and wrong
//    colours remain, a few cyan motes re-form so the level can always finish.

import { COL, GAME } from '../config.js';
import { LEVELS } from './levels.js';
import { Motes, SIZE_R, SIZE_VALUE, ALIVE, COLLECTING, GONE } from './motes.js';

const MAX_PULSES = 4;
const RING = '#75CFFF';
const HINT = 'rgba(230,246,255,1)';
const DASH = [2, 7];
const NO_DASH = [];
const TAU = Math.PI * 2;

export class Game {
  constructor({ stream, sparks, ripples, sprites, events }) {
    this.stream = stream;
    this.sparks = sparks;
    this.ripples = ripples;
    this.sprites = sprites;
    this.events = events;
    this.motes = new Motes(160);

    this.pX = new Float32Array(MAX_PULSES);
    this.pY = new Float32Array(MAX_PULSES);
    this.pAge = new Float32Array(MAX_PULSES);
    this.pId = new Int32Array(MAX_PULSES);
    this.pOn = new Uint8Array(MAX_PULSES);
    this.nextPulseId = 1;

    this.box = { x: 0, y: 0, w: 1, h: 1 };
    this.S = 1;
    this.level = LEVELS[0];
    this.levelIndex = 0;
    this.energy = 0;
    this.cost = 6;
    this.cap = 12;
    this.radius = 100;
    this.remaining = 0;
    this.complete = false;
    this.completeAt = 0;
    this.denyAt = -10;
    this.stuckFor = 0;
    this.recoveries = 0;
    this.stats = { collected: 0, pulses: 0, converted: 0, time: 0 };
  }

  get levelCount() { return LEVELS.length; }
  get hasNext() { return this.levelIndex < LEVELS.length - 1; }
  get ready() { return !this.complete && this.energy >= this.cost; }
  get charge() { return Math.min(1, this.energy / this.cost); }

  setBox(box, S) {
    this.box = box;
    this.S = S;
    this.radius = this.level.radius * Math.min(box.w, box.h);
    this.motes.layout(box);
  }

  load(index, t) {
    const L = LEVELS[index];
    this.levelIndex = index;
    this.level = L;
    const m = this.motes;
    m.clear();
    const list = L.build();
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      m.add(p.u, p.v, p.col, p.size, t + 0.2 + k * 0.022);
    }
    m.layout(this.box);
    this.cost = L.cost;
    this.cap = L.cost * GAME.chargesMax;
    this.radius = L.radius * Math.min(this.box.w, this.box.h);
    this.energy = 0;
    this.remaining = m.count;
    this.complete = false;
    this.stuckFor = 0;
    this.recoveries = 0;
    this.pOn.fill(0);
    this.stats.collected = 0;
    this.stats.pulses = 0;
    this.stats.converted = 0;
    this.stats.time = 0;
    this.events.emit('level', index);
  }

  // Returns true if a pulse fired.
  tryPulse(t) {
    if (!this.ready) {
      this.denyAt = t;
      this.events.emit('deny');
      return false;
    }
    let slot = 0;
    for (let i = 0; i < MAX_PULSES; i++) if (!this.pOn[i]) { slot = i; break; }
    this.pX[slot] = this.stream.hx;
    this.pY[slot] = this.stream.hy;
    this.pAge[slot] = 0;
    this.pId[slot] = this.nextPulseId++;
    this.pOn[slot] = 1;
    this.energy -= this.cost;
    this.stats.pulses++;
    this.events.emit('pulse', slot);
    return true;
  }

  update(dt, t) {
    const m = this.motes, st = this.stream, S = this.S;
    if (!this.complete) this.stats.time += dt;

    this.updatePulses(dt, t);

    const sway = this.level.sway * 3 * S;
    const headN = st.n < GAME.headZone ? st.n : GAME.headZone;
    const thrBase = st.width * 0.9 + GAME.collectMargin * S;
    const repel = st.width + GAME.repelReach * S;
    const spring = 10 * dt;
    const damp = Math.exp(-4 * dt);
    const push = 700 * S * dt;

    let remaining = 0, cyanLeft = 0, wrongLeft = 0;

    for (let i = 0; i < m.count; i++) {
      const state = m.state[i];
      if (state === GONE) continue;
      if (state === COLLECTING) {
        if (t - m.t0[i] >= GAME.collectTime) { m.state[i] = GONE; continue; }
        remaining++;
        continue;
      }
      remaining++;

      const x = m.x[i] + m.ox[i] + Math.sin(t * 0.5 + m.ph[i]) * sway;
      const y = m.y[i] + m.oy[i] + Math.cos(t * 0.41 + m.ph[i] * 1.3) * sway;
      m.dx[i] = x;
      m.dy[i] = y;

      const isCyan = m.col[i] === COL.CYAN;
      if (isCyan) cyanLeft++; else wrongLeft++;
      if (t - m.bornAt[i] < GAME.appearTime * 0.6) continue; // still arriving

      // Nearest point of the stream's head zone.
      let best = 1e12, bk = 0;
      for (let k = 0; k < headN; k++) {
        const ddx = x - st.px[k], ddy = y - st.py[k];
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < best) { best = d2; bk = k; }
      }
      const r = SIZE_R[m.size[i]] * S;
      const converted = t - m.convAt[i] >= GAME.convertTime;

      if (isCyan && converted) {
        const thr = thrBase + r;
        if (best < thr * thr) { this.collect(i, t, x, y); continue; }
      } else if (!isCyan) {
        // Wrong colour: part gently around the stream, no penalty.
        const reach = repel + r;
        if (best < reach * reach) {
          const d = Math.sqrt(best) + 0.001;
          const f = 1 - d / reach;
          m.ovx[i] += ((x - st.px[bk]) / d) * f * push;
          m.ovy[i] += ((y - st.py[bk]) / d) * f * push;
        }
      }
      m.ovx[i] = (m.ovx[i] - m.ox[i] * spring) * damp;
      m.ovy[i] = (m.ovy[i] - m.oy[i] * spring) * damp;
      m.ox[i] += m.ovx[i] * dt;
      m.oy[i] += m.ovy[i] * dt;
    }

    this.remaining = remaining;

    if (!this.complete && m.count > 0 && remaining === 0) {
      this.complete = true;
      this.completeAt = t;
      this.events.emit('complete', this.levelIndex);
    }

    // Fairness: never leave the player without a way forward.
    let pulsing = false;
    for (let i = 0; i < MAX_PULSES; i++) if (this.pOn[i]) pulsing = true;
    if (!this.complete && !pulsing && cyanLeft === 0 && wrongLeft > 0 && this.energy < this.cost) {
      this.stuckFor += dt;
      if (this.stuckFor > GAME.stuckDelay) { this.recover(t); this.stuckFor = 0; }
    } else {
      this.stuckFor = 0;
    }
  }

  collect(i, t, x, y) {
    const m = this.motes, S = this.S;
    m.state[i] = COLLECTING;
    m.t0[i] = t;
    m.dx[i] = x;
    m.dy[i] = y;
    const before = this.energy;
    this.energy = Math.min(this.cap, this.energy + SIZE_VALUE[m.size[i]]);
    this.stats.collected++;
    const big = m.size[i];
    for (let k = 0; k < 3 + big; k++) {
      const a = (k / (3 + big)) * TAU + m.ph[i];
      const sp = (18 + 10 * big) * S;
      this.sparks.emit(x, y, Math.cos(a) * sp, Math.sin(a) * sp, k % 2 ? COL.ICE : COL.CYAN,
        (0.4 + 0.15 * big) * S, 0.45 + 0.1 * big, 0.6);
    }
    this.ripples.spawn(x, y, COL.CYAN, (10 + 4 * big) * S, 0.28, 0.55);
    // Reaching a full charge gets one quiet acknowledgement at the head.
    const c = this.cost;
    if (Math.floor(before / c) < Math.floor(this.energy / c)) {
      this.ripples.spawn(this.stream.hx, this.stream.hy, COL.ICE, 26 * S, 0.3, 0.8);
      this.events.emit('charged', Math.floor(this.energy / c));
    }
    this.events.emit('collect', i);
  }

  convert(i, t, id) {
    const m = this.motes;
    m.lastPulse[i] = id;
    m.fromCol[i] = m.col[i];
    m.col[i] = COL.CYAN;
    m.convAt[i] = t;
    this.stats.converted++;
    this.events.emit('convert', i);
  }

  updatePulses(dt, t) {
    const m = this.motes;
    const R = this.radius;
    for (let p = 0; p < MAX_PULSES; p++) {
      if (!this.pOn[p]) continue;
      this.pAge[p] += dt;
      const prog = Math.min(1, this.pAge[p] / GAME.pulseTime);
      const front = R * (1 - (1 - prog) * (1 - prog) * (1 - prog));
      const ox = this.pX[p], oy = this.pY[p], id = this.pId[p];
      const f2 = front * front;
      for (let i = 0; i < m.count; i++) {
        if (m.state[i] !== ALIVE || m.col[i] === COL.CYAN || m.lastPulse[i] === id) continue;
        if (t - m.bornAt[i] < 0) continue;
        const dx = m.dx[i] - ox, dy = m.dy[i] - oy;
        if (dx * dx + dy * dy <= f2) this.convert(i, t, id);
      }
      if (this.pAge[p] > GAME.pulseTime + 0.45) this.pOn[p] = 0;
    }
  }

  // Re-form just enough cyan to afford one more pulse.
  recover(t) {
    const m = this.motes;
    const need = this.cost - this.energy;
    const k = Math.min(6, Math.ceil(need / SIZE_VALUE[1]));
    const base = this.recoveries * 0.9 + this.levelIndex;
    for (let j = 0; j < k; j++) {
      const a = base + (j / k) * TAU;
      if (m.add(0.5 + Math.cos(a) * 0.3, 0.5 + Math.sin(a) * 0.3, COL.CYAN, 1, t + j * 0.12) < 0) break;
    }
    m.layout(this.box);
    this.recoveries++;
    this.events.emit('recover', k);
  }

  // ---------- rendering ----------

  // Motes are solid objects: drawn with normal blending.
  drawMotes(ctx, t) {
    const m = this.motes, S = this.S, spr = this.sprites.mote;
    const st = this.stream;
    for (let i = 0; i < m.count; i++) {
      const state = m.state[i];
      if (state === GONE) continue;
      let a = (t - m.bornAt[i]) / GAME.appearTime;
      if (a <= 0) continue;
      if (a > 1) a = 1;
      const ea = 1 - (1 - a) * (1 - a);
      let x = m.dx[i], y = m.dy[i];
      let scale = 0.55 + 0.45 * ea;
      let alpha = ea;
      if (state === COLLECTING) {
        const p = Math.min(1, (t - m.t0[i]) / GAME.collectTime);
        const e = p * p;
        x += (st.hx - x) * e;
        y += (st.hy - y) * e;
        scale *= 1 - p * 0.8;
        alpha *= 1 - p;
      }
      const D = SIZE_R[m.size[i]] * S * 5 * scale * (1 + 0.03 * Math.sin(t * 1.3 + m.ph[i]));
      const h = D / 2;
      const conv = (t - m.convAt[i]) / GAME.convertTime;
      if (conv < 1) {
        ctx.globalAlpha = alpha;
        ctx.drawImage(spr[m.fromCol[i]], x - h, y - h, D, D);
        ctx.globalAlpha = alpha * (conv < 0 ? 0 : conv);
        ctx.drawImage(spr[m.col[i]], x - h, y - h, D, D);
      } else {
        ctx.globalAlpha = alpha;
        ctx.drawImage(spr[m.col[i]], x - h, y - h, D, D);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Additive: pulse fronts and the brief light of conversion.
  drawPulses(ctx, t) {
    const R = this.radius, soft = this.sprites.soft;
    ctx.strokeStyle = RING;
    for (let p = 0; p < MAX_PULSES; p++) {
      if (!this.pOn[p]) continue;
      const age = this.pAge[p];
      const prog = Math.min(1, age / GAME.pulseTime);
      const front = R * (1 - (1 - prog) * (1 - prog) * (1 - prog));
      const fade = age < GAME.pulseTime ? 1 : 1 - (age - GAME.pulseTime) / 0.45;
      const D = front * 2.2;
      ctx.globalAlpha = 0.07 * fade * (1 - prog * 0.5);
      ctx.drawImage(soft[COL.CYAN], this.pX[p] - D / 2, this.pY[p] - D / 2, D, D);
      ctx.globalAlpha = 0.5 * fade;
      ctx.lineWidth = 1.4 - prog * 0.6;
      ctx.beginPath();
      ctx.arc(this.pX[p], this.pY[p], Math.max(1, front), 0, TAU);
      ctx.stroke();
    }
    // Conversion glints.
    const m = this.motes, S = this.S;
    for (let i = 0; i < m.count; i++) {
      const c = (t - m.convAt[i]) / GAME.convertTime;
      if (c < 0 || c >= 1 || m.state[i] === GONE) continue;
      const D = SIZE_R[m.size[i]] * S * 9;
      ctx.globalAlpha = 0.5 * (1 - c);
      ctx.drawImage(soft[COL.CYAN], m.dx[i] - D / 2, m.dy[i] - D / 2, D, D);
    }
    ctx.globalAlpha = 1;
  }

  // When a pulse is ready: a faint dashed reach around the head, and a thin
  // outline on each wrong-colour mote currently inside it. This is how the
  // player learns what the pulse will do before using it.
  drawReach(ctx, t) {
    if (!this.ready) return;
    const st = this.stream, m = this.motes, S = this.S, R = this.radius;
    const R2 = R * R;
    ctx.strokeStyle = HINT;
    ctx.lineWidth = 1;
    ctx.setLineDash(DASH);
    ctx.lineDashOffset = -t * 6;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.arc(st.hx, st.hy, R, 0, TAU);
    ctx.stroke();
    ctx.setLineDash(NO_DASH);
    ctx.globalAlpha = 0.45;
    for (let i = 0; i < m.count; i++) {
      if (m.state[i] !== ALIVE || m.col[i] === COL.CYAN || t < m.bornAt[i]) continue;
      const dx = m.dx[i] - st.hx, dy = m.dy[i] - st.hy;
      if (dx * dx + dy * dy > R2) continue;
      ctx.beginPath();
      ctx.arc(m.dx[i], m.dy[i], SIZE_R[m.size[i]] * S + 3.5 * S, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
