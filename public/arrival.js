// Draw one short cue on the play surface. The camera and all hit targets stay put.
export function arrival(scene, player, dock, action) {
  const doc = action.ownerDocument;
  const view = doc.defaultView;
  // A separate query keeps per-frame .matches reads from swallowing change events.
  const reduced = view.matchMedia('(prefers-reduced-motion: reduce)');
  if (scene.kind !== 'webgl2' || reduced.matches || doc.hidden || !action.animate) return;
  const controller = new AbortController();
  const { signal } = controller;
  const end = () => controller.abort();
  const interrupt = [
    'keydown', 'pointerdown', 'click', 'resize', 'blur', 'visibilitychange', 'webglcontextlost',
  ];
  for (const event of interrupt) {
    view.addEventListener(event, end, { capture: true, signal });
  }
  reduced.addEventListener('change', end, { signal });

  // The game has already queued its first play draw. Project once after that draw.
  view.requestAnimationFrame(() => {
    if (signal.aborted || !action.isConnected || scene.kind !== 'webgl2') return end();
    const [x, y] = scene.project(player.x, 0, player.z);
    const [u, v] = scene.project(dock.x, 0, dock.z);
    const line = doc.createElement('span');
    line.setAttribute('aria-hidden', 'true');
    line.style.cssText = `
      position:absolute; pointer-events:none; left:${x}px; top:${y - 1}px;
      width:${Math.hypot(u - x, v - y)}px; height:2px; transform-origin:left center;
      rotate:${Math.atan2(v - y, u - x)}rad; border-radius:2px;
      border-right:4px solid #ffffef;
      background:linear-gradient(90deg, transparent 6%, #ffd07a 52%, #ffffed);
      box-shadow:0 0 5px #ffb753, 0 0 14px 2px #ffae4780;`;
    doc.getElementById('tags').prepend(line);
    line.animate([
      { transform: 'scaleX(0)' },
      { transform: 'scaleX(1)', offset: 0.55 },
      { opacity: 1, offset: 0.72 },
      { opacity: 0 },
    ], { duration: 1050, easing: 'ease-in-out', fill: 'forwards' });

    const glint = doc.createElement('span');
    glint.setAttribute('aria-hidden', 'true');
    glint.style.cssText = `position:absolute; inset:0; pointer-events:none;
      background:linear-gradient(110deg,transparent 33%,#fff9 50%,transparent 67%);`;
    const { position, overflow } = action.style;
    action.style.position = 'relative';
    action.style.overflow = 'hidden';
    action.append(glint);
    const sweep = glint.animate(
      { transform: ['translateX(-100%)', 'translateX(100%)'] },
      { delay: 450, duration: 800, easing: 'ease-in-out', fill: 'both' },
    );
    sweep.onfinish = sweep.oncancel = end;
    signal.addEventListener('abort', () => {
      line.remove();
      glint.remove();
      action.style.position = position;
      action.style.overflow = overflow;
    });
  });
}
