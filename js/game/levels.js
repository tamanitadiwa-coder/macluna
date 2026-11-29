// Prototype levels. Layouts are hand-arranged in normalised coordinates
// (u = 0..1 across, v = 0..1 down the play area) and fully deterministic,
// so difficulty can be evaluated and tuned.
//
//   size: 0 small (1 energy), 1 medium (2), 2 large (3)
//   cost: energy one pulse needs
//   radius: pulse reach, as a fraction of the play area's short side
//   sway: how much motes drift in place (L3 makes timing matter)

import { COL } from '../config.js';

const { CYAN, VIOLET, MAGENTA, AMBER } = COL;

// Small seeded PRNG (mulberry32) for repeatable jitter.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mote = (u, v, col, size) => ({ u, v, col, size });

// A knot: one centre mote with a ring around it.
function knot(out, u, v, col, ring, rad, rot, sizes) {
  out.push(mote(u, v, col, sizes[0]));
  for (let i = 0; i < ring; i++) {
    const a = rot + (i / ring) * Math.PI * 2;
    out.push(mote(u + Math.cos(a) * rad, v + Math.sin(a) * rad * 0.62, col, sizes[(i + 1) % sizes.length]));
  }
}

// Level 1 — a single rising curve of cyan teaches collection; a small violet
// knot at the end is the first thing the player can't take, so the pulse
// arrives exactly when it's needed.
function level1() {
  const out = [];
  const sizes = [0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 2];
  for (let i = 0; i < sizes.length; i++) {
    const k = i / (sizes.length - 1);
    out.push(mote(0.5 + 0.24 * Math.sin(k * Math.PI * 1.55 + 0.25), 0.86 - k * 0.5, CYAN, sizes[i]));
  }
  knot(out, 0.64, 0.2, VIOLET, 3, 0.055, -0.4, [1, 0]);
  return out;
}

// Level 2 — two cyan arcs and three single-colour knots. There is energy for
// about two pulses at a time, so routing and spending matter.
function level2() {
  const out = [];
  const arcL = [0, 1, 0, 0, 1, 0, 2, 0];
  for (let i = 0; i < arcL.length; i++) {
    const k = i / (arcL.length - 1);
    out.push(mote(0.17 + 0.08 * Math.sin(k * Math.PI), 0.88 - k * 0.46, CYAN, arcL[i]));
  }
  const arcR = [0, 0, 1, 0, 2, 0, 1, 0];
  for (let i = 0; i < arcR.length; i++) {
    const k = i / (arcR.length - 1);
    out.push(mote(0.83 - 0.08 * Math.sin(k * Math.PI), 0.62 - k * 0.48, CYAN, arcR[i]));
  }
  knot(out, 0.44, 0.15, VIOLET, 4, 0.06, 0.3, [1, 0, 0]);
  knot(out, 0.58, 0.47, MAGENTA, 4, 0.06, 0.9, [2, 0]);
  knot(out, 0.43, 0.76, AMBER, 4, 0.06, 0.1, [1, 0]);
  return out;
}

// Level 3 — a staggered lattice in diagonal colour bands. Wrong colours are
// spread out and sway, and the pulse is smaller: placement and timing matter.
function level3() {
  const out = [];
  const rand = seeded(31337);
  const rows = 8;
  const band = [CYAN, VIOLET, CYAN, MAGENTA, AMBER, CYAN, VIOLET];
  for (let r = 0; r < rows; r++) {
    const odd = r % 2 === 1;
    const cols = odd ? 5 : 6;
    for (let c = 0; c < cols; c++) {
      const u = 0.12 + (c + (odd ? 0.5 : 0)) * (0.76 / 5) + (rand() - 0.5) * 0.025;
      const v = 0.08 + r * (0.82 / (rows - 1)) + (rand() - 0.5) * 0.02;
      const roll = rand();
      out.push(mote(u, v, band[(r * 2 + c) % band.length], roll < 0.18 ? 2 : roll < 0.5 ? 1 : 0));
    }
  }
  return out;
}

export const LEVELS = [
  { name: 'First light', cost: 6, radius: 0.32, sway: 0.6, build: level1 },
  { name: 'Three knots', cost: 8, radius: 0.3, sway: 0.8, build: level2 },
  { name: 'Lattice', cost: 8, radius: 0.28, sway: 1.8, build: level3 },
];
