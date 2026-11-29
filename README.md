# MACLUNA

An original premium mobile colour-flow puzzle game. You guide a stream of liquid light with your finger through a dark, atmospheric field of glowing particles.

**Status:** Step 1, the visual foundation (movement, atmosphere and interface). No gameplay yet.

## Run locally

The game uses ES modules, so serve the folder rather than opening the file directly:

```
python -m http.server 8000
```

Then open http://localhost:8000. Add `#debug` to the URL to show frame rate.

## Deploy (GitHub Pages)

Settings → Pages → Deploy from a branch → `main` / root.

## Structure

```
index.html          page + minimal HUD
css/style.css       HUD, safe areas, scroll lock
js/main.js          canvas, loop, resize, pause
js/config.js        palette + tuning values
js/stream.js        liquid-light stream (motion + rendering)
js/particles.js     three-layer particle field + reactions
js/background.js    gradient plate, ambient light, vignette
js/effects.js       sparks + ripples (pooled)
js/input.js         pointer input, iOS scroll/zoom lock
js/sprites.js       pre-rendered glow sprites
```

No frameworks, no build step, no external services.
