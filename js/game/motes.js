// Gameplay motes stored in typed arrays (no per-frame allocation).

export const SIZE_R = [3.4, 4.8, 6.4];  // body radius (px at scale 1)
export const SIZE_VALUE = [1, 2, 3];   // energy each size gives

export const ALIVE = 0;
export const COLLECTING = 1;
export const GONE = 2;

export class Motes {
  constructor(capacity = 160) {
    this.cap = capacity;
    const f = () => new Float32Array(capacity);
    this.u = f(); this.v = f();         // normalised layout position
    this.x = f(); this.y = f();         // layout position in px
    this.dx = f(); this.dy = f();       // displayed position (sway + nudge)
    this.ox = f(); this.oy = f();       // nudge offset
    this.ovx = f(); this.ovy = f();
    this.bornAt = f();                  // time it starts fading in
    this.t0 = f();                      // collection start time
    this.convAt = f();                  // conversion start time
    this.ph = f();
    this.size = new Uint8Array(capacity);
    this.col = new Uint8Array(capacity);
    this.fromCol = new Uint8Array(capacity);
    this.state = new Uint8Array(capacity);
    this.lastPulse = new Int32Array(capacity);
    this.count = 0;
  }

  clear() { this.count = 0; }

  add(u, v, col, size, bornAt) {
    if (this.count >= this.cap) return -1;
    const i = this.count++;
    this.u[i] = u; this.v[i] = v;
    this.col[i] = col; this.fromCol[i] = col;
    this.size[i] = size;
    this.state[i] = ALIVE;
    this.bornAt[i] = bornAt;
    this.convAt[i] = -100;
    this.t0[i] = 0;
    this.ox[i] = this.oy[i] = this.ovx[i] = this.ovy[i] = 0;
    this.lastPulse[i] = -1;
    // Deterministic phase so a level always moves the same way.
    this.ph[i] = (i * 2.399963) % 6.2832;
    return i;
  }

  // box.transpose turns the layout 90° (u runs down, v runs across).
  layout(box) {
    const tr = !!box.transpose;
    for (let i = 0; i < this.count; i++) {
      this.x[i] = box.x + (tr ? this.v[i] : this.u[i]) * box.w;
      this.y[i] = box.y + (tr ? this.u[i] : this.v[i]) * box.h;
      this.dx[i] = this.x[i];
      this.dy[i] = this.y[i];
    }
  }
}
