// Unified touch / pen / mouse input via Pointer Events.
// Tracks a single active pointer so a second finger can't hijack the stream.

export function attachInput(el, { onDown, onMove, onUp }) {
  let active = -1;
  let left = 0;
  let top = 0;

  const measure = () => {
    const r = el.getBoundingClientRect();
    left = r.left;
    top = r.top;
  };
  measure();

  el.addEventListener('pointerdown', (e) => {
    if (active !== -1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    active = e.pointerId;
    try { el.setPointerCapture(active); } catch (_) { /* not critical */ }
    onDown(e.clientX - left, e.clientY - top);
    e.preventDefault();
  });

  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== active) return;
    onMove(e.clientX - left, e.clientY - top);
    e.preventDefault();
  });

  const end = (e) => {
    if (e.pointerId !== active) return;
    active = -1;
    onUp();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);

  // iOS Safari: block page scroll, rubber-banding, pinch and double-tap zoom.
  const block = (e) => { if (e.cancelable) e.preventDefault(); };
  document.addEventListener('touchmove', block, { passive: false });
  document.addEventListener('gesturestart', block, { passive: false });
  document.addEventListener('gesturechange', block, { passive: false });
  document.addEventListener('dblclick', block, { passive: false });
  el.addEventListener('contextmenu', block);

  return {
    measure,
    cancel() {
      if (active === -1) return;
      try { el.releasePointerCapture(active); } catch (_) { /* ignore */ }
      active = -1;
      onUp();
    },
  };
}
