import { createAtlas } from './atlas.js';
import { Mesh } from './mesh.js';
import { camera, clamp, random, mix } from './math.js';
import { pipeline } from './gl.js';
import { populate, drawSignals, drawNodes, drawCelebration } from './yard.js';
import { drawOperator, fireflies } from './actors.js';
import { drawTrain, drawRoute, stopAt } from './rail.js';
import { stations } from '../map.js';

// The game keeps its synchronous createScene contract. Only an explicit
// preference loads this module. A missing optional module keeps the stock view.
function renderPreference() {
  try {
    return globalThis.localStorage?.getItem('yard:render') ?? null;
  } catch {
    return null;
  }
}
const choice = renderPreference();
let optIn;
if (choice === 'switchyard' || choice === 'switchyard-high') {
  try {
    optIn = (await import('./switchyard.js')).switchyard;
  } catch (error) {
    console.warn('Switchyard unavailable, using standard graphics.', error);
  }
}

function three(gl) {
  const economy = choice === 'economy';
  const look = optIn?.(gl.canvas, choice === 'switchyard-high');
  const gpu = pipeline(gl, economy || !!look?.automatic, look?.code);
  const land = new Mesh(1 << 20);
  const dynamic = look?.moving ?? new Mesh(1 << 17);
  populate(land, look?.railMaterial);
  gpu.bake(land);
  const lights = land.lights;
  land.data = null; // static triangles now live on the GPU
  let cam,
    pixelLimit = 2200000,
    last = '';
  function draw(frame) {
    const { width, height, lobby, time, actors, shift, step, elapsed } = frame;
    const key = [width, height, lobby, shift, frame.step].join('/');
    const changed = last !== key;
    if (changed) {
      cam = camera(width, height, lobby);
      const scale = economy
        ? Math.min(1, Math.sqrt(485000 / (width * height)))
        : Math.min(Math.max(1, devicePixelRatio), 1.6, Math.sqrt(pixelLimit / (width * height)));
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
    if (look) look.weather(frame);
    else fireflies(dynamic, time, random(771));
    gpu.scene(cam, shift, step === 5, [focus.x, focus.z], dynamic, lights, changed);
  }
  // Keep the stock cache key and cadence. Only Nightshift samples frame times.
  function adaptive(frame) {
    const next = look.budget(frame);
    if (next !== pixelLimit) {
      pixelLimit = next;
      last = '';
    }
    draw(frame);
  }
  return {
    draw: look ? adaptive : draw,
    project: (...p) => cam.project(...p),
    ground: (...p) => cam.ground(...p),
    kind: 'webgl2',
    view: look ? 'switchyard' : economy ? 'economy' : 'webgl2',
  };
}

export function createScene(canvas) {
  if (choice !== 'atlas') {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (gl) {
      try {
        const scene = three(gl);
        canvas.dataset.renderer = scene.kind;
        function useAtlas() {
          if (scene.kind === 'atlas') return;
          const replacement = canvas.cloneNode();
          delete replacement.dataset.switchyard;
          replacement.dataset.renderer = 'atlas';
          canvas.replaceWith(replacement);
          Object.assign(scene, createAtlas(replacement), { view: 'atlas' });
        }
        canvas.addEventListener(
          'webglcontextlost',
          (event) => {
            event.preventDefault();
            useAtlas();
          },
          { once: true },
        );
        // Resizing the framebuffer on an adaptive tier change can fail under
        // memory pressure. Keep the same host scene and use the same frame.
        if (optIn) {
          const draw = scene.draw;
          scene.draw = (frame) => {
            try {
              draw(frame);
            } catch (error) {
              console.warn('Switching to Atlas view.', error);
              useAtlas();
              scene.draw(frame);
            }
          };
        }
        return scene;
      } catch (error) {
        console.warn('Switching to Atlas view.', error);
        const copy = canvas.cloneNode();
        delete copy.dataset.switchyard;
        canvas.replaceWith(copy);
        canvas = copy;
      }
    }
  }
  canvas.dataset.renderer = 'atlas';
  return createAtlas(canvas);
}
