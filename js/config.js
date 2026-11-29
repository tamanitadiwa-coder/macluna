// MACLUNA — shared constants and tuning values.
// Distances are in CSS pixels at a 390px-wide reference screen and are
// multiplied by the scene scale `S` at runtime.

export const PALETTE = {
  cyan: '#75CFFF',
  ice: '#A9DFFF',
  violet: '#A78BFA',
  magenta: '#F472B6',
  amber: '#FFB86B',
};

// Colour indices used by sprites and particle arrays.
export const COL = { CYAN: 0, ICE: 1, VIOLET: 2, MAGENTA: 3, AMBER: 4 };
export const COLOR_ORDER = ['cyan', 'ice', 'violet', 'magenta', 'amber'];

// Rendering resolution cap. iPhone 15 reports DPR 3; 2 keeps the glow
// crisp while cutting the pixel count by more than half.
export const MAX_DPR = 2;

export const STREAM = {
  maxPoints: 150,     // stored path points (ring capacity)
  spacing: 5,         // px between stored points
  life: 2.3,          // seconds a body point lives before draining away
  lengthFactor: 0.86, // max length as a fraction of the short screen side

  follow: 9,          // how strongly the head is pulled toward the finger
  response: 11,       // how quickly velocity adapts (lower = more liquid lag)
  maxSpeed: 2600,     // px/s ceiling while dragging
  releaseMax: 1500,   // px/s ceiling carried into momentum

  cruise: 105,        // px/s the stream settles to when free
  settle: 0.85,       // rate it eases from fling speed to cruise
  wander: 0.75,       // rad/s of gentle organic turning
  turnRate: 2.6,      // steering responsiveness when free
  edgeMargin: 0.17,   // soft wall distance (fraction of short side)
  wallSteer: 2.4,
  wallBrake: 5,

  relax: 2.4,         // body smoothing (liquid settling)
  drift: 7,           // px/s of secondary flow on older body points

  width: 7.6,         // half-width of the stream at the head
  wave: 5.5,          // undulation amplitude toward the tail
  glowSize: 13,       // outer glow stamp size relative to width
};
