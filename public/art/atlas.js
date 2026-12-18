// Original low-power, plan-view renderer. Same world coordinates as the 3D yard.
import { stations } from '../map.js';

export function createAtlas(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let cx, cy, unit;
  function project(x, y, z) { return [cx + x * unit, cy + (z * .75 - y * .66) * unit]; }
  function ground(x, y) { return [(x - cx) / unit, (y - cy) / (unit * .75)]; }

  function draw(frame) {
    const { width: w, height: h, time: t, actors, lobby, step, shift } = frame;
    const dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const compact = w <= 650;
    const split=!lobby && !compact && h<=680;
    cx = w * (split ? .695 : lobby && !compact ? .71 : .5);
    cy = h * (lobby ? compact ? .20 : .5 : compact ? .44 : split ? .518 : .46);
    unit = Math.min(w / (split ? 34.5 : lobby && !compact ? 25 : 18.3), h / (compact ? 20 : split ? 18 : 15.7));
    const bg = ctx.createLinearGradient(0, 0, w * .35, h);
    bg.addColorStop(0, '#0d162e');
    bg.addColorStop(.38, shift ? '#135347' : '#42365d');
    bg.addColorStop(1, '#081120');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    function disc(x, y, radius, fill) {
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = fill; ctx.fill();
    }
    for (let i = 0; i < 180; i++) {
      disc((i * 547.73) % w, (i * 123.71 + t * 1.7) % h, i % 4 / 3 + .4, '#ffe8ac99');
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(unit, .75 * unit);
    function path(points, color, width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const p of points) ctx.lineTo(p.x, p.z);
      ctx.stroke();
    }
    function tile(x, z, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, z, w, h);
    }
    for (let side of [-1, 1]) {
      for (let i = 0; i < 60; i++) {
        const x = side * (8 + i % 13), z = Math.sin(i * 54.1) * 12, height = 1 + i % 5;
        tile(x, z, .95, height, '#111a2d');
        tile(x + .12, z + .2, .6, .09, i % 3 ? '#7891a9' : '#ffc285');
      }
    }
    tile(-8.1, -5.9, 16.2, 13, '#0a1727');
    tile(-8.1, -6, 16.2, 12, '#7c859d');
    for (let i = -8; i < 8; i++) for (let j = -6; j < 6; j++) {
      tile(i, j, 1, 1, '#1a2940');
      tile(i, j, .97, .97, shift ? '#193d40' : (i+j)%2 ? '#304059' : '#2a3952');
    }
    const rail = [{ x:-12, z:2.55 }, ...stations, { x:12, z:2.55 }];
    ctx.lineJoin = 'round';
    path(rail, '#0b172a', .61);
    path(rail, '#617c91', .34);
    path(rail, '#1b2c43', .22);
    path(rail.slice(0, step + 2), '#fbd486', .1);
    if (step === stations.length) path(rail, '#78f4cf', .18);
    for (const [i, s] of stations.entries()) {
      const color = i === step ? '#ffcc7a' : i < step ? '#7af3d5' : '#8199b6';
      disc(s.x, s.z, 1.05, '#122037');
      disc(s.x, s.z, .83, color);
      disc(s.x, s.z, .76, '#21304b');
      disc(s.x, s.z, .38 + Math.sin(t * 3) * (i === step ? .06 : 0), color);
    }
    if (frame.support?.ready) {
      const s=stations[frame.support.next];
      path([stations[step],s],'#8dffdf',.032);
    }
    if (step===stations.length) for (let i=0;i<36;i++) {
      const a=i*2.41+t*.35, r=2.2+(i%9)*.42;
      disc(Math.cos(a)*r, Math.sin(a)*r,.043+i%3*.02,i%2?'#ffdf9d':'#69f6d1');
    }
    for (const node of frame.observer?.nodes ?? []) {
      const x=node.slot===1?-3.36:3.36;
      tile(x-.45,.12,.9,.78,'#172239');
      const c=node.capacity;
      if (c?.lanes) tile(x-.38,.36,.76*c.busy/c.lanes,.21,node.status==='ready'?'#6bf7d1':'#f7dc71');
      else disc(x,.49,.086,'#90a2bb');
    }
    for (const a of actors) {
      const x = a.x, z = a.z;
      disc(x, z + .1, .44, '#05091580');
      tile(x - .21, z - .6, .42, .65, a.tint);
      disc(x, z - .75, .32, '#172237');
      disc(x, z - .79, .29, a.tint);
      tile(x - .2, z - .8, .4, .19, '#0f1a2e');
      const hover = z - .95 + Math.sin(t * 3) * .08;
      disc(x + .6, hover, .2, '#162033');
      disc(x + .6, hover, .14, a.tint);
      if (a.shell !== 'Orb') {
        tile(x + .31, hover - .12, .11, .16, a.tint);
        tile(x + .79, hover - .12, .11, .16, a.tint);
      }
    }
    ctx.restore();
  }
  return { draw, project, ground, kind: 'atlas' };
}
