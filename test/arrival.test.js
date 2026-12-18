import assert from 'node:assert/strict';
import test from 'node:test';
import { arrival } from '../public/arrival.js';

// Only the two decorative spans need animation. No renderer, clock or network mock.
function setup({ kind = 'webgl2', reduce = false, hidden = false } = {}) {
  const view = new EventTarget();
  const motion = Object.assign(new EventTarget(), { matches: reduce });
  const frames = [], effects = [], projected = [];
  view.matchMedia = () => motion;
  view.requestAnimationFrame = (run) => frames.push(run);
  const doc = {
    defaultView: view, hidden,
    createElement: () => ({
      style: {},
      setAttribute(name, value) { this[name] = value; },
      animate(keys, timing) {
        const effect = { node: this, timing };
        effects.push(effect);
        return effect;
      },
      remove() { this.removed = true; },
    }),
    getElementById: () => ({ prepend() {} }),
  };
  const action = {
    ownerDocument: doc, isConnected: true, style: { position: 'static', overflow: 'visible' },
    append() {}, animate() {},
  };
  const scene = {
    kind,
    project(x, y, z) {
      projected.push([x, y, z]);
      return [x, z];
    },
  };
  arrival(scene, { x: 1, z: 2 }, { x: 4, z: 6 }, action);
  return { view, frames, effects, projected, motion, action, scene };
}

test('Atlas, reduced motion and hidden pages never queue the arrival', () => {
  for (const options of [{ kind: 'atlas' }, { reduce: true }, { hidden: true }]) {
    assert.equal(setup(options).frames.length, 0);
  }
});

test('First input passes through before projection and prevents a late cue', () => {
  const { view, frames, effects, projected } = setup();
  assert.ok(view.dispatchEvent(new Event('keydown', { cancelable: true })));
  frames.shift()();
  assert.deepEqual([effects.length, projected.length, frames.length], [0, 0, 0]);
});

test('One projection per endpoint, no animation loop and no hit targets', () => {
  const { frames, effects, projected, action } = setup();
  frames.shift()();
  assert.deepEqual(projected, [[1, 0, 2], [4, 0, 6]]);
  assert.equal(frames.length, 0);
  assert.equal(effects.length, 2);
  for (const { node, timing } of effects) {
    assert.equal(node['aria-hidden'], 'true');
    assert.match(node.style.cssText, /pointer-events:\s*none/);
    assert.ok((timing.delay ?? 0) + timing.duration <= 1250);
  }
  effects[1].onfinish();
  assert.ok(effects.every(({ node }) => node.removed));
  assert.deepEqual(action.style, { position: 'static', overflow: 'visible' });
});

test('Pointer, keyboard, fallback and live motion changes dismiss the cue immediately', () => {
  for (const type of ['pointerdown', 'keydown', 'webglcontextlost', 'resize', 'change']) {
    const { frames, effects, motion, view } = setup();
    frames.shift()();
    const target = type === 'change' ? motion : view;
    assert.ok(target.dispatchEvent(new Event(type, { cancelable: true })));
    assert.ok(effects.every(({ node }) => node.removed), type);
  }
});
