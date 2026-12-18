import test from 'node:test';
import assert from 'node:assert/strict';
import { camera, random } from '../public/art/math.js';
import { Mesh } from '../public/art/mesh.js';
import { populate, drawSignals, drawCelebration, drawNodes } from '../public/art/yard.js';
import { atLength, stopAt, drawRoute, drawTrain } from '../public/art/rail.js';
import { drawOperator, fireflies } from '../public/art/actors.js';
import { stations, suits, shells, tints } from '../public/map.js';

test('Projection and picking agree for every station on wide, narrow and split screens', () => {
  for (const [w, h] of [
    [1440, 900],
    [1024, 600],
    [390, 844],
    [320, 568],
    [820, 380],
  ]) {
    const view = camera(w, h, false);
    for (const s of stations) {
      const [x, y] = view.project(s.x, 0, s.z);
      assert.ok(x > 0 && x < w && y > 0 && y < h);
      const [gx, gz] = view.ground(x, y);
      assert.ok(Math.abs(gx - s.x) < 1e-9 && Math.abs(gz - s.z) < 1e-9);
    }
  }
});

test('Train follows increasing stop distances and reaches each station in order', () => {
  let last = 0;
  for (const [i, s] of stations.entries()) {
    const pos = atLength(stopAt(i) + 1.45);
    assert.ok(Math.hypot(s.x - pos.x, s.z - pos.z) < 0.001);
    assert.ok(stopAt(i) > last);
    last = stopAt(i);
  }
  assert.ok(stopAt(5) > last);
});

function checkMesh(m) {
  assert.equal(m.length % 30, 0);
  assert.equal(m.lights.length % 8, 0);
  assert.ok(m.data.subarray(0, m.length).every(Number.isFinite));
  assert.ok(m.lights.every(Number.isFinite));
}

test('Generated yard and every operator, shell and outcome produce finite mesh and light buffers', () => {
  const m = new Mesh();
  populate(m);
  checkMesh(m);
  assert.ok(m.length > 30 * 10000);
  for (const [i, suit] of suits.entries())
    for (const [j, shell] of shells.entries()) {
      m.clear();
      const actor = {
        x: 0,
        z: 0,
        moving: true,
        online: true,
        suit,
        shell,
        tint: tints[(i + j) % 6],
        seat: 0,
        heading: 1,
      };
      drawOperator(m, actor, 1.3);
      checkMesh(m);
    }
  for (let step = 0; step <= 5; step++) {
    m.clear();
    drawRoute(m, step, 2.1);
    drawTrain(m, stopAt(step), 2.1, step);
    drawSignals(m, step, 2.1);
    drawCelebration(m, { step, time: 2.1, elapsed: 0.9, paired: [0, 1, 2], actors: [] });
    drawNodes(
      m,
      {
        nodes: [
          { slot: 1, status: 'ready', capacity: { lanes: 4, busy: 2 } },
          { slot: 2, status: 'unknown', capacity: null },
        ],
      },
      1,
    );
    fireflies(m, 1, random(771));
    checkMesh(m);
  }
});
