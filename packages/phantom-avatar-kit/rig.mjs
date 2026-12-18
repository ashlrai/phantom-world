// SPDX-License-Identifier: MIT
// Rigid pivots in metres. +Y is up, +Z is forward. No clock, scene or data source.
export const roles = Object.freeze(['human', 'chief']);
export const actions = Object.freeze(['idle', 'follow', 'point', 'inspect']);
export const periods = Object.freeze({ idle: 4.8, follow: 1.12, point: 3.6, inspect: 3.2 });

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const tau = 2 * Math.PI;

// This consumes an explicit presentation cue, never a work status. Missing cues fail closed.
export function resolveAction(cue) {
  if (!cue || !actions.includes(cue.action) || cue.action === 'idle') return 'idle';
  const t = cue.target;
  return t?.visible === true && t.current === true && t.known === true && Number.isFinite(t.bearing)
    && Math.abs(t.bearing) <= Math.PI / 2
    && (t.elevation === undefined || (Number.isFinite(t.elevation) && Math.abs(t.elevation) <= Math.PI / 2))
    ? cue.action : 'idle';
}

// Y-X-Z order allows pitch in the direction selected by yaw.
export function quat(x = 0, y = 0, z = 0) {
  const a = Math.sin(x / 2), b = Math.sin(y / 2), c = Math.sin(z / 2);
  const i = Math.cos(x / 2), j = Math.cos(y / 2), k = Math.cos(z / 2);
  return [a*j*k + i*b*c, i*b*k - a*j*c, i*j*c - a*b*k, i*j*k + a*b*c];
}

export function createRig(role) {
  if (!roles.includes(role)) throw new RangeError('Expected human or chief');
  const human = role === 'human';
  const hip = human ? .655 : .45, thigh = human ? .27 : .173, shin = human ? .26 : .157;
  const arm = human ? .251 : .198, forearm = human ? .208 : .167;
  const joints = [];
  const add = (name, parent, x, y, z = 0) => {
    const p = joints.findIndex(j => j.name === parent);
    const offset = [x, y, z];
    const origin = offset.map((v, i) => v + (p >= 0 ? joints[p].origin[i] : 0));
    joints.push({name, parent: p, offset, origin});
  };
  add('hips', null, 0, hip);
  add('spine', 'hips', 0, human ? .062 : .036);
  add('head', 'spine', 0, human ? .455 : .342);
  add('eyes', 'head', 0, human ? .221 : .223, human ? .258 : .253);
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left';
    add(side+'Thigh', 'hips', sign * (human ? .111 : .118), 0);
    add(side+'Knee', side+'Thigh', 0, -thigh);
    add(side+'Foot', side+'Knee', 0, -shin);
    add(side+'Arm', 'spine', sign * (human ? .24 : .23), human ? .35 : .26);
    add(side+'Elbow', side+'Arm', 0, -arm);
    add(side+'Hand', side+'Elbow', 0, -forearm);
    add(side+'Index', side+'Hand', sign * .013, human ? -.078 : -.067, .034);
  }
  add('folio','spine',0,human ? .184 : .153,human ? -.185 : -.251);
  return {role, joints, thigh, shin, arm, forearm};
}

// The host owns root motion. A cycle covers stride metres on level ground.
export function stride(rig) { return (rig.thigh + rig.shin) * 1.02; }

export function samplePose(rig, cue = {}, seconds = 0, {reducedMotion = false, distance} = {}) {
  const action = resolveAction(cue), human = rig.role === 'human';
  const poses = rig.joints.map(({offset}) => ({t: [...offset], q: [0,0,0,1], s: [1,1,1]}));
  const named = Object.create(null);
  rig.joints.forEach(({name}, i) => { named[name] = poses[i]; });
  const set = (name, ...xyz) => { named[name].q = quat(...xyz); };
  const follow = action === 'follow', point = action === 'point', inspect = action === 'inspect';
  const t = action === 'idle' ? null : cue.target;
  const yaw = t ? t.bearing : 0, tilt = t?.elevation ?? 0;
  const duration = periods[action];
  const time = Number.isFinite(seconds) ? (seconds % duration) / duration : 0;
  const cycles = follow && Number.isFinite(distance) ? (distance % stride(rig)) / stride(rig) : time;
  const phase = reducedMotion || cycles === 0 ? 0 : (cycles < 0 ? cycles+1 : cycles) * tau;
  const wave = Math.sin(phase), breath = reducedMotion ? 0 : Math.sin(phase * 2);
  const lean = inspect ? .23 : follow ? .12 : point ? -.035 : .018;
  const twist = point ? .33*yaw : inspect ? .34*yaw : follow ? .085*wave : .035*wave;
  set('spine', lean + .012*breath, twist, inspect ? -.045 : .014*wave);
  set('head', (inspect ? .38 : -.035) - .48*tilt - .36*lean + .026*breath,
    clamp(yaw*(inspect ? .42 : .79) - twist, -.86, .86) + (follow ? 0 : wave*.072),
    (inspect ? .15 : .02) + .033*wave);
  if (inspect) {
    // A blank field book, stowed on the back for the other three actions.
    named.folio.t = [0, human ? .301 : .224, human ? .426 : .346];
    set('folio', .73 + .03*wave);
  }
  if (!reducedMotion && !follow) {
    const blink = clamp(1 - Math.abs(phase - 4.7) * 7.6, 0, 1);
    named.eyes.s[1] = 1 - blink * .91;
  }

  // Analytic two-link legs. The stance foot moves linearly backwards while
  // the other foot lifts and returns. The ankle cancels both joint rotations.
  const L = rig.thigh + rig.shin;
  const drop = (follow ? .061 - .043 * wave*wave : inspect ? .043 : .01) * L;
  named.hips.t[1] -= drop;
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left';
    const active = sign === (yaw < 0 ? -1 : 1);
    const step = ((phase / tau + (sign < 0 ? .5 : 0)) % 1 + 1) % 1;
    const swing = step >= .5;
    const u = swing ? 2*step-1 : 2*step;
    const z = follow ? stride(rig) * (swing ? -.25 + .5*u*u*(3-2*u) : .25 - .5*u)
      : (inspect ? -.075 : point ? .06 : .033) * (active ? 1 : -1) * L;
    const lift = follow && swing ? .15 * L * Math.sin(Math.PI*u)**2 : 0;
    const y = L - drop - lift;
    const knee = Math.acos(clamp((y*y + z*z - rig.thigh**2 - rig.shin**2)/(2*rig.thigh*rig.shin), -1, 1));
    const thigh = -Math.atan2(z, y) - Math.atan2(rig.shin*Math.sin(knee), rig.thigh + rig.shin*Math.cos(knee));
    set(side+'Thigh', thigh);
    set(side+'Knee', knee);
    // Cancel the leg in X before the small toe-out rotation in local Y.
    // Reversing this order rolls a planted sole through the floor.
    const a = -.5*(thigh+knee), b = sign*.0475;
    named[side+'Foot'].q = [Math.sin(a)*Math.cos(b), Math.cos(a)*Math.sin(b),
      Math.sin(a)*Math.sin(b), Math.cos(a)*Math.cos(b)];
    let shoulder = [.14 + .021*wave, 0, sign*.135], elbow = [-.32], hand = [.11];
    if (follow) {
      shoulder = [.055 + sign * .47 * Math.cos(phase), 0, sign*.12];
      elbow = [-.48 + sign*.12*wave];
    } else if (point && active) {
      // The elbow, wrist and index contribute -.254 radians together.
      shoulder = [-Math.PI/2 + .254 - clamp(tilt,-.65,.65) - lean*Math.cos(yaw-twist)
        + .009*wave, yaw - twist, sign*.024];
      elbow = [-.214];
      hand = [.045];
    } else if (inspect) {
      shoulder = [-.865, -.205*sign, sign*.08];
      elbow = [-1.127];
      hand = [-.135, -.1*sign];
    }
    set(side+'Arm', ...shoulder);
    set(side+'Elbow', ...elbow);
    set(side+'Hand', ...hand);
    set(side+'Index', point && active ? -.085 : 1.52);
  }
  return {action, poses};
}
