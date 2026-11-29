// DOM interface. sync() is called every frame but only touches the DOM when
// a displayed value actually changes.

const C = 2 * Math.PI * 26;   // ring circumference (r = 26 in the SVG)
const GAP = 7;                // gap between segments, in stroke length

export class Hud {
  constructor() {
    this.levelLabel = document.getElementById('levelLabel');
    this.remainingEl = document.getElementById('remaining');
    this.pulseBtn = document.getElementById('pulseBtn');
    this.tracks = this.pulseBtn.querySelectorAll('.seg-track');
    this.fills = this.pulseBtn.querySelectorAll('.seg-fill');
    this.intro = document.getElementById('intro');
    this.introLevel = document.getElementById('introLevel');
    this.introName = document.getElementById('introName');
    this.pauseOverlay = document.getElementById('pauseOverlay');
    this.levelPick = document.getElementById('levelPick');
    this.doneOverlay = document.getElementById('doneOverlay');
    this.doneKicker = document.getElementById('doneKicker');
    this.doneStats = document.getElementById('doneStats');
    this.doneNote = document.getElementById('doneNote');
    this.nextBtn = document.getElementById('nextBtn');
    this.replayBtn = document.getElementById('replayBtn');

    this.segCount = this.tracks.length;
    this.segLen = C / this.segCount - GAP;
    for (let i = 0; i < this.segCount; i++) {
      const off = String(-(i * (C / this.segCount) + GAP / 2));
      this.tracks[i].style.strokeDasharray = `${this.segLen} ${C}`;
      this.tracks[i].style.strokeDashoffset = off;
      this.fills[i].style.strokeDashoffset = off;
    }

    this.shown = { level: -1, remaining: -1, energy: -1, ready: null, deny: -10 };
  }

  buildLevelPicker(count, onPick) {
    for (let i = 0; i < count; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = String(i + 1);
      b.setAttribute('aria-label', `Level ${i + 1}`);
      b.addEventListener('click', () => onPick(i));
      this.levelPick.appendChild(b);
    }
  }

  sync(game) {
    const s = this.shown;
    if (s.level !== game.levelIndex) {
      s.level = game.levelIndex;
      this.levelLabel.textContent = `Level ${game.levelIndex + 1}`;
      const picks = this.levelPick.querySelectorAll('button');
      picks.forEach((b, i) => b.setAttribute('aria-current', String(i === game.levelIndex)));
    }
    if (s.remaining !== game.remaining) {
      s.remaining = game.remaining;
      this.remainingEl.textContent = game.remaining > 0 ? `${game.remaining} left` : '';
    }
    if (s.energy !== game.energy) {
      s.energy = game.energy;
      for (let i = 0; i < this.segCount; i++) {
        let f = (game.energy - i * game.cost) / game.cost;
        f = f < 0 ? 0 : f > 1 ? 1 : f;
        this.fills[i].style.strokeDasharray = `${this.segLen * f} ${C}`;
        this.fills[i].style.opacity = f > 0 ? '1' : '0';
      }
    }
    const ready = game.ready;
    if (s.ready !== ready) {
      const wasReady = s.ready;
      s.ready = ready;
      this.pulseBtn.classList.toggle('is-ready', ready);
      // Draw attention only the first time a pulse becomes available.
      if (ready && wasReady === false && game.stats.pulses === 0) this.pulseBtn.classList.add('is-new');
      if (!ready) this.pulseBtn.classList.remove('is-new');
      const charges = Math.floor(game.energy / game.cost);
      this.pulseBtn.setAttribute('aria-label', ready ? `Pulse, ${charges} ready` : 'Pulse, charging');
    }
    if (s.deny !== game.denyAt) {
      s.deny = game.denyAt;
      this.pulseBtn.classList.remove('is-deny');
      void this.pulseBtn.offsetWidth; // restart the animation
      this.pulseBtn.classList.add('is-deny');
    }
  }

  showIntro(index, name) {
    this.introLevel.textContent = `Level ${index + 1}`;
    this.introName.textContent = name;
    this.intro.classList.remove('is-on');
    void this.intro.offsetWidth;
    this.intro.classList.add('is-on');
  }

  setPause(on) {
    if (on) this.intro.classList.remove('is-on');
    this.pauseOverlay.classList.toggle('is-on', on);
    this.pauseOverlay.setAttribute('aria-hidden', String(!on));
  }

  showDone(game) {
    this.intro.classList.remove('is-on');
    const st = game.stats;
    const secs = Math.round(st.time);
    const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    this.doneKicker.textContent = `Level ${game.levelIndex + 1} · ${game.level.name}`;
    this.doneStats.textContent =
      `${time}  ·  ${st.pulses} ${st.pulses === 1 ? 'pulse' : 'pulses'}  ·  ${st.converted} converted`;
    if (game.hasNext) {
      this.nextBtn.hidden = false;
      this.nextBtn.textContent = 'Next level';
      this.doneNote.textContent = '';
    } else {
      this.nextBtn.hidden = false;
      this.nextBtn.textContent = 'Level 1';
      this.doneNote.textContent = 'That’s every test level so far.';
    }
    this.doneOverlay.classList.add('is-on');
    this.doneOverlay.setAttribute('aria-hidden', 'false');
  }

  hideDone() {
    this.doneOverlay.classList.remove('is-on');
    this.doneOverlay.setAttribute('aria-hidden', 'true');
  }
}
