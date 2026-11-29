// MACLUNA — Step 1: visual foundation.
// Owns the canvas, the frame loop, resizing, pause and wiring between systems.

import { MAX_DPR, COL } from './config.js';
import { buildSprites } from './sprites.js';
import { Background } from './background.js';
import { ParticleField } from './particles.js';
import { Stream } from './stream.js';
import { Sparks, Ripples } from './effects.js';
import { attachInput } from './input.js';

const canvas = document.getElementById('arena');
const ctx = canvas.getContext('2d', { alpha: false });
const pauseBtn = document.getElementById('pauseBtn');
const pauseScreen = document.getElementById('pauseScreen');
const hudTop = document.querySelector('.hud-top');
const hudBottom = document.querySelector('.hud-bottom');
const debugEl = document.getElementById('debug');

const sprites = buildSprites();
const bg = new Background(sprites);
const field = new ParticleField(420);
const stream = new Stream();
const sparks = new Sparks(240);
const ripples = new Ripples(18);

// Preallocated stream samples for particle reactions.
const MAX_SAMPLES = 64;
const sX = new Float32Array(MAX_SAMPLES);
const sY = new Float32Array(MAX_SAMPLES);
const sW = new Float32Array(MAX_SAMPLES);

let W = 0, H = 0, DPR = 1, S = 1;
let t = 0, last = 0, raf = 0;
let running = false, paused = false;
let camX = 0, camY = 0;
let headAcc = 0, bodyAcc = 0;

// ---------- sizing ----------

function resize() {
  const w = Math.max(1, Math.round(window.innerWidth));
  const h = Math.max(1, Math.round(window.innerHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  if (w === W && h === H && dpr === DPR) return;

  const first = W === 0;
  const sx = first ? 1 : w / W;
  const sy = first ? 1 : h / H;
  W = w; H = h; DPR = dpr;
  S = Math.max(0.85, Math.min(1.5, Math.min(w, h) / 390));

  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  bg.resize(w, h);
  const topInset = hudTop.getBoundingClientRect().bottom;
  const bottomInset = h - hudBottom.getBoundingClientRect().top;
  stream.setBounds(w, h, S, topInset, bottomInset);

  if (first) {
    field.init(w, h);
    stream.reset(t);
  } else {
    field.rescale(sx, sy, w, h);
    stream.rescale(sx, sy);
    ripples.rescale(sx, sy);
  }
  input.measure();
  if (!running) render();
}

let resizeQueued = false;
function queueResize() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => { resizeQueued = false; resize(); });
}

// ---------- input ----------

const input = attachInput(canvas, {
  onDown(x, y) {
    if (paused) return;
    stream.press(x, y);
    ripples.spawn(x, y, COL.ICE, 30 * S, 0.22, 1.1);
  },
  onMove(x, y) { stream.move(x, y); },
  onUp() { stream.release(); },
});

// ---------- simulation ----------

function emitSparks(dt) {
  const sp = stream.speed;
  const nx = -stream.dirY, ny = stream.dirX;

  // Head: shed motes in proportion to speed.
  headAcc += dt * Math.min(90, 8 + sp / (S * 18));
  while (headAcc >= 1) {
    headAcc -= 1;
    const side = Math.random() * 2 - 1;
    const r = stream.width * 1.3 * side;
    const a = Math.random() * 6.2832;
    const mag = (8 + Math.random() * 34) * S;
    const roll = Math.random();
    const col = roll < 0.62 ? COL.ICE : roll < 0.9 ? COL.CYAN : roll < 0.96 ? COL.VIOLET : COL.AMBER;
    sparks.emit(
      stream.hx + nx * r, stream.hy + ny * r,
      stream.vx * 0.1 + nx * side * 22 * S + Math.cos(a) * mag,
      stream.vy * 0.1 + ny * side * 22 * S + Math.sin(a) * mag,
      col, (0.55 + Math.random() * 0.75) * S, 0.8 + Math.random() * 1.2, 0.7 + Math.random() * 0.3,
    );
  }

  // Body: a few slow motes lifting off the tail.
  bodyAcc += dt * 7;
  while (bodyAcc >= 1) {
    bodyAcc -= 1;
    const n = stream.n;
    if (n < 8) break;
    const i = Math.floor(n * (0.15 + Math.random() * 0.8));
    const a = Math.random() * 6.2832;
    const mag = (4 + Math.random() * 12) * S;
    sparks.emit(
      stream.px[i], stream.py[i], Math.cos(a) * mag, Math.sin(a) * mag,
      Math.random() < 0.7 ? COL.ICE : COL.VIOLET,
      (0.35 + Math.random() * 0.4) * S, 1.2 + Math.random() * 1.4, 0.35 + Math.random() * 0.35,
    );
  }
}

function update(dt) {
  stream.update(dt, t);

  // Smoothed camera for gentle parallax depth.
  const k = 1 - Math.exp(-1.1 * dt);
  camX += (stream.hx - W / 2 - camX) * k;
  camY += (stream.hy - H / 2 - camY) * k;

  const ns = stream.getSamples(sX, sY, sW, MAX_SAMPLES);
  field.update(dt, t, S, sX, sY, sW, ns, ripples, 0.5 + 0.5 * stream.energy);

  emitSparks(dt);
  sparks.update(dt, t);
  ripples.update(dt);
}

// ---------- rendering ----------

function render() {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  bg.drawBase(ctx);

  ctx.globalCompositeOperation = 'lighter';
  bg.drawAmbient(ctx, t, stream.hx, stream.hy, stream.energy);
  field.draw(ctx, 0, sprites, camX, camY, t);
  field.draw(ctx, 1, sprites, camX, camY, t);
  ripples.draw(ctx);
  stream.draw(ctx, t, sprites);
  sparks.draw(ctx, sprites);
  field.draw(ctx, 2, sprites, camX, camY, t);

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  bg.drawVignette(ctx);
}

// ---------- loop ----------

const debug = location.hash === '#debug';
let fpsFrames = 0, fpsTime = 0, workMax = 0;

function frame(now) {
  raf = requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt <= 0) return;
  if (dt > 1 / 30) dt = 1 / 30; // never jump after a hitch

  const w0 = debug ? performance.now() : 0;
  t += dt;
  update(dt);
  render();

  if (debug) {
    workMax = Math.max(workMax, performance.now() - w0);
    fpsFrames++;
    fpsTime += (now - (frame.prev || now)) / 1000;
    if (fpsTime >= 0.5) {
      debugEl.textContent =
        `${Math.round(fpsFrames / fpsTime)} fps  ·  cpu max ${workMax.toFixed(1)} ms\n` +
        `${W}×${H} @${DPR}x  ·  ${field.count} particles  ·  ${stream.n} pts`;
      fpsFrames = 0; fpsTime = 0; workMax = 0;
    }
    frame.prev = now;
  }
}

function start() {
  if (running) return;
  running = true;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

function stop() {
  running = false;
  cancelAnimationFrame(raf);
}

function setPaused(p) {
  if (p === paused) return;
  paused = p;
  document.body.classList.toggle('is-paused', p);
  pauseScreen.setAttribute('aria-hidden', String(!p));
  pauseBtn.setAttribute('aria-label', p ? 'Resume' : 'Pause');
  if (p) {
    input.cancel();
    stop();
  } else {
    start();
  }
}

pauseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  setPaused(!paused);
});
pauseScreen.addEventListener('click', () => setPaused(false));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === ' ' || e.key === 'p') {
    e.preventDefault();
    setPaused(!paused);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { input.cancel(); stop(); }
  else if (!paused) start();
});

window.addEventListener('resize', queueResize);
window.addEventListener('orientationchange', queueResize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', queueResize);

// ---------- boot ----------

if (debug) debugEl.hidden = false;
resize();
start();
requestAnimationFrame(() => document.body.classList.add('is-ready'));
