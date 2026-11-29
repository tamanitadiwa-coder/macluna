# MACLUNA

An original premium mobile colour-flow puzzle game. You guide a stream of liquid light with your finger, collect light of your own colour, and use energy pulses to turn other colours into yours.

**Status:** Step 2, the first playable version (three test levels).

## How it plays

- Drag anywhere to steer the cyan stream. It keeps flowing when you let go.
- Pass the stream's head over **cyan** motes to collect them. Each one adds energy (small 1, medium 2, large 3).
- Other colours can't be collected and never hurt you; the stream just nudges them aside.
- When a ring segment around the pulse button is full, tap it (or press Space) to **pulse**. Every other-coloured mote inside the dashed reach circle turns cyan. Up to two pulses can be stored.
- Clear every mote to finish the level.
- If you run out of cyan with too little energy for a pulse, a few cyan motes re-form so you can always finish.

## Run locally

```
python -m http.server 8000
```

Then open http://localhost:8000. Add `#debug` to the URL for frame rate and energy readouts.

## Deploy (GitHub Pages)

Settings → Pages → Deploy from a branch → `main` / root.

## Structure

```
index.html            page, HUD, pause and cleared screens
css/style.css         interface styling, safe areas, scroll lock
js/main.js            canvas, layout, loop, input routing, level flow
js/config.js          palette, stream tuning, gameplay constants
js/hud.js             DOM interface (energy ring, counts, overlays)
js/stream.js          liquid-light stream (motion + rendering)
js/particles.js       ambient dust
js/background.js      backdrop, arena frame, vignette
js/effects.js         sparks + ripples (pooled)
js/input.js           pointer input, iOS scroll/zoom lock
js/sprites.js         pre-rendered sprites
js/game/levels.js     the three test levels (deterministic layouts)
js/game/motes.js      gameplay mote storage
js/game/game.js       rules: collection, energy, pulse, completion
js/game/events.js     event hub for future sound/haptics
```

No frameworks, no build step, no external services.
