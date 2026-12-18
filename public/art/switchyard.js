// Optional presentation layer for the host camera and geometry. No room,
// evidence or participant state is stored here. No clock or input listeners.
import { Mesh } from './mesh.js';
import { random } from './math.js';
import * as shaders from './shaders.js';
import { frameBudget } from './budget.js';

// Display-referred light, applied before the host caches its static pass.
// Negative emission is reserved for the two actual rail strips by track().
// Inspection is a neutral outline. The timeline alone describes the selected
// recording, which may be older than the newest frame in visualState().
const skyFragment = shaders.skyWith(`
  vec3 dusk = col * vec3(.61,.87,1.21) + vec3(.005,.035,.077);
  col = mix(col, dusk, (1.-dawn)*(1.-shift)*smoothstep(.06,.38,rad));
`);
const worldFragment = shaders.worldWith(`
  if(shift>.0) {
    if(vGlow<-.5) col=mix(col,vec3(.63,.94,1.),.68+.32*max(0.,n.y));
  } else if(dawn<.5) {
    // Preserve the authored emission of signals and observer lamps.
    float metal=1.-smoothstep(.0,.85,vGlow);
    vec3 cold=col*vec3(.71,.91,1.13)+vec3(.0,.013,.04);
    cold+=vec3(.31,.087,.009)*max(0.,vColor.r-vColor.b);
    cold+=vec3(1.,.61,.28)*(spec*.23+pool.r*.38);
    if(n.y>.98 && abs(p.y)<.004) {
      // Station light broken into wet seams and ripples in world space.
      float ripple=sin(p.z*47.+sin(p.x*31.))*.045+sin(p.z*107.+p.x*9.)*.027;
      vec2 q=p.xz-focus;
      float lightStreak=exp(-abs(q.x+ripple)*2.9-abs(q.y-1.1)*.62);
      float edge=exp(-abs(abs(p.z)-5.7)*2.);
      cold=cold*vec3(.56,.67,.82)+vec3(.023,.064,.095);
      cold+=(1.+ripple*5.)*(vec3(.75,.39,.10)*lightStreak+vec3(.06,.26,.31)*edge);
    }
    if(vGlow<-.5) cold+=vec3(.16,.16,.11)*max(0.,n.y);
    col=mix(col,cold,metal);
  }
`);

// Lower facet counts for animated round details only. Keep the platform,
// rails, station positions, player poses, interactive bounds and camera intact.
class MovingMesh extends Mesh {
  post(x, y, z, a, b, h, color, glow, n = 8, offset) {
    super.post(x, y, z, a, b, h, color, glow, Math.min(n, this.limited ? 5 : 8), offset);
  }
  ring(x, y, z, r, w, h, color, glow, n = 32) {
    super.ring(x, y, z, r, w, h, color, glow, Math.min(n, this.limited ? 12 : 22));
  }
}

export function switchyard(canvas, high) {
  const moving = high ? new Mesh(1 << 17) : new MovingMesh(1 << 17);
  const budget = frameBudget(!high, matchMedia('(pointer: coarse)').matches);
  const rng = random(7831);
  const drops = Array.from({ length: high ? 460 : 190 }, () => ({
    x: rng() * 16 - 8, z: rng() * 12 - 6, phase: rng(), speed: .74 + .5 * rng(),
  }));
  let last;
  return {
    automatic: !high,
    moving,
    code: { ...shaders, skyFragment, worldFragment },
    railMaterial: -1,
    budget({ dt }) {
      // Host dt is seconds and already capped at 100 ms. Do not use time:
      // the host intentionally freezes that value for reduced motion.
      budget.observe(dt * 1000);
      const tier = budget.tier ?? 'high';
      if (last !== tier) {
        canvas.dataset.switchyard = last = tier;
        moving.limited = budget.limited;
      }
      return high ? 2200000 : budget.cap;
    },
    weather({ time, shift, step }) {
      if (!time || shift || step === 5) return;
      const count = moving.limited ? 72 : drops.length;
      const width = moving.limited ? .024 : .013;
      for (let i = 0; i < count; i++) {
        const d = drops[i], t = (time * d.speed + d.phase) % 1;
        const x = d.x + .55 * t, y = 6.4 * (1 - t), z = d.z;
        moving.quad([x, y, z], [x + width, y, z],
          [x + width - .016, y + .18, z], [x - .016, y + .18, z], '#7396b5', .36);
      }
    },
  };
}
