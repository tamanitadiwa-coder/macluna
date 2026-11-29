// MACLUNA — Step 2: first playable.
// Owns the canvas, layout, frame loop, input routing, pause and level flow.

import { MAX_DPR, GAME } from './config.js';
import { buildSprites } from './sprites.js';
import { Background } from './background.js';
import { ParticleField } from './particles.js';
import { Stream } from './stream.js';
import { Sparks, Ripples } from './effects.js';
import { attachInput } from './input.js';
import { Events } from './game/events.js';
import { Game } from './game/game.js';
import { LEVELS } from './game/levels.js';
import { Hud } from './hud.js';

const canvas = document.getElementById('arena');
const ctx = canvas.getContext('2d', { alpha: false });
const hudTop = document.querySelector('.hud-top');
const hudBottom = document.querySelector('.hud-bottom');
const pauseBtn = document.getElementById('pauseBtn');
const pulseBtn = document.getElementById('pulseBtn');
const pauseOverlay = document.getElementById('pauseOverlay');
const debugEl = document.getElementById('debug');

const sprites = buildSprites();
const bg = new Background(sprites);
const dust = new ParticleField(160);
const stream = new Stream();
const sparks = new Sparks(160);
const ripples = new Ripples(24);
const events = new Events();
const game = new Game({ stream, sparks, ripples, sprites, events });
const hud = new Hud();

const MAX_SAMPLES = 64;
const sX = new Float32Array(MAX_SAMPLES);
const sY = new Float32Array(MAX_SAMPLES);
const sW = new Float32Array(MAX_SAMPLES);

let W = 0, H = 0, DPR = 1, S = 1;
let arena = { x: 0, y: 0, w: 1, h: 1 };
let t = 0, last = 0, raf = 0;
let running = false, paused = false, doneShown = false;
let camX = 0, camY = 0;

// ---------- layout ----------

function px(v) { return parseFloat(v) || 0; }

function computeArena(w, h) {
  const topCS = getComputedStyle(hudTop);
  const safeL = Math.max(0, px(topCS.paddingLeft) - (w >= 700 ? 30 : 22));
  const safeR = Math.max(0, px(topCS.paddingRight) - (w >= 700 ? 18 : 10));
  const top = hudTop.getBoundingClientRect().bottom + 6;
  const bottom = hudBottom.getBoundingClientRect().top - 8;
  const side = w >= 700 ? 24 : 12;
  const x = safeL + side;
  const width = w - safeL - safeR - side * 2;
  return { x, y: top, w: Math.max(40, width), h: Math.max(40, bottom - top) };
}

// The level layout box keeps a portrait-to-square shape inside the arena so
// levels play the same on phones and wide screens.
// In wide arenas (landscape, desktop) the layout is turned 90° so levels keep
// their proportions instead of being squeezed.
function computeBox(a) {
  const pad = Math.min(a.w, a.h) * 0.04;
  let w = a.w - pad * 2, h = a.h - pad * 2;
  const transpose = w / h > 1.25;
  // Constrain the short/long ratio of the layout to 0.5–0.95.
  const across = transpose ? h : w, along = transpose ? w : h;
  let ac = across, al = along;
  if (ac / al > 0.95) ac = al * 0.95;
  else if (ac / al < 0.5) al = ac / 0.5;
  if (transpose) { h = ac; w = al; } else { w = ac; h = al; }
  return { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 2, w, h, transpose };
}

function resize() {
  const w = Math.max(1, Math.round(window.innerWidth));
  const h = Math.max(1, Math.round(window.innerHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  if (w === W && h === H && dpr === DPR) return;

  const first = W === 0;
  const oldArena = arena;
  const sx = first ? 1 : w / W, sy = first ? 1 : h / H;
  W = w; H = h; DPR = dpr;
  S = Math.max(0.85, Math.min(1.4, Math.min(w, h) / 390));

  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  arena = computeArena(w, h);
  bg.resize(w, h, arena);
  const inset = 4;
  stream.setBounds(arena.x + inset, arena.y + inset, arena.x + arena.w - inset, arena.y + arena.h - inset, S);
  game.setBox(computeBox(arena), S);

  if (first) {
    dust.init(w, h);
    stream.reset(t);
  } else {
    dust.rescale(sx, sy, w, h);
    const ax = arena.w / oldArena.w, ay = arena.h / oldArena.h;
    stream.remap(ax, arena.x - oldArena.x * ax, ay, arena.y - oldArena.y * ay);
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
  onDown(x, y) { if (!paused) stream.press(x, y); },
  onMove(x, y) { stream.move(x, y); },
  onUp() { stream.release(); },
});

function pulse() {
  if (paused || doneShown) return;
  game.tryPulse(t);
}

// pointerdown (not click) so a second finger can pulse while steering.
pulseBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  pulse();
});
pulseBtn.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); pulse(); }
});

// ---------- level flow ----------

function startLevel(i) {
  game.load(i, t);
  doneShown = false;
  hud.hideDone();
  hud.showIntro(i, LEVELS[i].name);
}

hud.buildLevelPicker(LEVELS.length, (i) => { startLevel(i); setPaused(false); });

document.getElementById('replayBtn').addEventListener('click', () => startLevel(game.levelIndex));
document.getElementById('nextBtn').addEventListener('click', () => {
  startLevel(game.hasNext ? game.levelIndex + 1 : 0);
});
pauseOverlay.addEventListener('click', (e) => {
  const act = e.target.closest('[data-act]');
  if (!act) return;
  if (act.dataset.act === 'resume') setPaused(false);
  if (act.dataset.act === 'restart') { startLevel(game.levelIndex); setPaused(false); }
});

// ---------- simulation ----------

function update(dt) {
  stream.update(dt, t);
  game.update(dt, t);

  const k = 1 - Math.exp(-1.1 * dt);
  camX += (stream.hx - W / 2 - camX) * k;
  camY += (stream.hy - H / 2 - camY) * k;
  const ns = stream.getSamples(sX, sY, sW, MAX_SAMPLES);
  dust.update(dt, t, S, sX, sY, ns);

  sparks.update(dt, t);
  ripples.update(dt);

  if (game.complete && !doneShown && t - game.completeAt > GAME.completeDelay) {
    doneShown = true;
    stream.release();
    input.cancel();
    hud.showDone(game);
  }
  hud.sync(game);
}

// ---------- rendering ----------

function render() {
  const charge = game.charge;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  bg.drawBase(ctx);
  bg.drawFrame(ctx);

  ctx.globalCompositeOperation = 'lighter';
  bg.drawStreamLight(ctx, stream.hx, stream.hy, charge);
  dust.draw(ctx, sprites, camX, camY, t);

  ctx.globalCompositeOperation = 'source-over';
  game.drawMotes(ctx, t);
  game.drawReach(ctx, t);

  ctx.globalCompositeOperation = 'lighter';
  game.drawPulses(ctx, t);
  ripples.draw(ctx);
  stream.draw(ctx, t, sprites, charge);
  sparks.draw(ctx, sprites);

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  bg.drawVignette(ctx);
}

// ---------- loop ----------

const debug = location.hash === '#debug';
let fpsFrames = 0, fpsTime = 0, workMax = 0, prevNow = 0;

function frame(now) {
  raf = requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt <= 0) return;
  if (dt > 1 / 30) dt = 1 / 30;

  const w0 = debug ? performance.now() : 0;
  t += dt;
  update(dt);
  render();

  if (debug) {
    workMax = Math.max(workMax, performance.now() - w0);
    fpsFrames++;
    fpsTime += prevNow ? (now - prevNow) / 1000 : 0;
    prevNow = now;
    if (fpsTime >= 0.5) {
      debugEl.textContent =
        `${Math.round(fpsFrames / fpsTime)} fps · cpu max ${workMax.toFixed(1)} ms\n` +
        `energy ${game.energy}/${game.cost} · left ${game.remaining}`;
      fpsFrames = 0; fpsTime = 0; workMax = 0;
    }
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
  hud.setPause(p);
  pauseBtn.setAttribute('aria-label', p ? 'Resume' : 'Pause');
  if (p) { input.cancel(); stop(); } else start();
}

pauseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!doneShown) setPaused(!paused);
});

window.addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); pulse(); }
  else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    e.preventDefault();
    if (!doneShown) setPaused(!paused);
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

if (debug) {
  debugEl.hidden = false;
  window.__macluna = { game, stream, get t() { return t; } };
}
resize();
startLevel(0);
start();
requestAnimationFrame(() => document.body.classList.add('is-ready'));
