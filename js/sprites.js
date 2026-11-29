// Pre-rendered glow sprites. Drawing cached gradients with drawImage is far
// cheaper than shadowBlur or per-frame gradients, especially on Safari.

import { PALETTE, COLOR_ORDER } from './config.js';

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function rgba(r, g, b, a) {
  return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}

// A point of light: a whitened pin-sharp core inside a soft coloured halo.
// The visible core is ~10% of the sprite diameter.
function dotSprite([r, g, b], size = 96) {
  const c = makeCanvas(size);
  const x = c.getContext('2d');
  const h = size / 2;
  const wr = r + (255 - r) * 0.7;
  const wg = g + (255 - g) * 0.7;
  const wb = b + (255 - b) * 0.7;
  const gr = x.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0.0, rgba(wr, wg, wb, 1));
  gr.addColorStop(0.07, rgba(wr, wg, wb, 0.92));
  gr.addColorStop(0.12, rgba(r, g, b, 0.55));
  gr.addColorStop(0.22, rgba(r, g, b, 0.2));
  gr.addColorStop(0.42, rgba(r, g, b, 0.06));
  gr.addColorStop(0.7, rgba(r, g, b, 0.015));
  gr.addColorStop(1.0, rgba(r, g, b, 0));
  x.fillStyle = gr;
  x.fillRect(0, 0, size, size);
  return c;
}

// Gaussian-like falloff for glows and ambient light.
function softSprite([r, g, b], size = 128) {
  const c = makeCanvas(size);
  const x = c.getContext('2d');
  const h = size / 2;
  const gr = x.createRadialGradient(h, h, 0, h, h, h);
  const k = 4.2;
  const edge = Math.exp(-k);
  for (let i = 0; i <= 12; i++) {
    const s = i / 12;
    const a = (Math.exp(-k * s * s) - edge) / (1 - edge);
    gr.addColorStop(s, rgba(r, g, b, a));
  }
  x.fillStyle = gr;
  x.fillRect(0, 0, size, size);
  return c;
}

// Out-of-focus disc for foreground depth: flat body, faint brighter rim.
function bokehSprite([r, g, b], size = 96) {
  const c = makeCanvas(size);
  const x = c.getContext('2d');
  const h = size / 2;
  const gr = x.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0.0, rgba(r, g, b, 0.5));
  gr.addColorStop(0.55, rgba(r, g, b, 0.55));
  gr.addColorStop(0.8, rgba(r, g, b, 0.7));
  gr.addColorStop(0.9, rgba(r, g, b, 0.3));
  gr.addColorStop(1.0, rgba(r, g, b, 0));
  x.fillStyle = gr;
  x.fillRect(0, 0, size, size);
  return c;
}

export function buildSprites() {
  const rgbs = COLOR_ORDER.map((k) => hexToRgb(PALETTE[k]));
  return {
    rgb: rgbs,
    dot: rgbs.map((c) => dotSprite(c)),
    soft: rgbs.map((c) => softSprite(c)),
    softLarge: rgbs.map((c) => softSprite(c, 256)),
    bokeh: rgbs.map((c) => bokehSprite(c)),
    white: dotSprite([255, 255, 255], 128),
  };
}
