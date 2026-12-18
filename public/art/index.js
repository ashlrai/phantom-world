import { createAtlas } from './atlas.js';
import { Mesh } from './mesh.js';
import { camera, clamp, random, mix } from './math.js';
import { pipeline } from './gl.js';
import { populate, drawSignals, drawNodes, drawCelebration } from './yard.js';
import { drawOperator, fireflies } from './actors.js';
import { drawTrain, drawRoute, stopAt } from './rail.js';
import { stations } from '../map.js';

function three(gl) {
  const economy = localStorage.getItem('yard:render') === 'economy';
  const gpu = pipeline(gl, economy);
  const land = new Mesh(1 << 20);
  const dynamic = new Mesh(1 << 17);
  populate(land);
  gpu.bake(land);
  const lights = land.lights;
  land.data = null; // static triangles now live on the GPU
  let cam,
    last = '';
  function draw(frame) {
    const { width, height, lobby, time, actors, shift, step, elapsed } = frame;
    const key = [width, height, lobby, shift, frame.step].join('/');
    const changed = last !== key;
    if (changed) {
      cam = camera(width, height, lobby);
      const scale = economy
        ? Math.min(1, Math.sqrt(485000 / (width * height)))
        : Math.min(Math.max(1, devicePixelRatio), 1.6, Math.sqrt(2200000 / (width * height)));
      gpu.setSize(Math.round(width * scale), Math.round(height * scale));
      last = key;
    }
    const start = stopAt(Math.max(0, step - 1)),
      end = stopAt(step);
    const k = time === 0 ? 1 : clamp(elapsed / (step === 5 ? 5.3 : 1.65), 0, 1);
    const travel = mix(start, end, k * k * (3 - 2 * k));
    const focus = stations[step] ?? stations[4];
    dynamic.clear();
    drawRoute(dynamic, step, time);
    drawTrain(dynamic, travel, time, step);
    drawSignals(dynamic, step, time);
    drawNodes(dynamic, frame.observer, time);
    drawCelebration(dynamic, frame);
    for (const actor of actors) drawOperator(dynamic, actor, time, lobby);
    fireflies(dynamic, time, random(771));
    gpu.scene(cam, shift, step === 5, [focus.x, focus.z], dynamic, lights, changed);
  }
  return { draw, project: (...p) => cam.project(...p), ground: (...p) => cam.ground(...p), kind: 'webgl2' };
}

export function createScene(canvas) {
  if (localStorage.getItem('yard:render') !== 'atlas') {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (gl) {
      try {
        const scene = three(gl);
        canvas.dataset.renderer = scene.kind;
        canvas.addEventListener(
          'webglcontextlost',
          (event) => {
            event.preventDefault();
            const replacement = canvas.cloneNode();
            replacement.dataset.renderer = 'atlas';
            canvas.replaceWith(replacement);
            Object.assign(scene, createAtlas(replacement));
          },
          { once: true },
        );
        return scene;
      } catch (error) {
        console.warn('Switching to Atlas view.', error);
        const copy = canvas.cloneNode();
        canvas.replaceWith(copy);
        canvas = copy;
      }
    }
  }
  canvas.dataset.renderer = 'atlas';
  return createAtlas(canvas);
}
