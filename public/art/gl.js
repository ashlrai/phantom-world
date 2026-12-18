import * as stock from './shaders.js';

// The landscape and its depth are cached together. Only animated objects, their
// soft halos, and the final color pass are submitted on a normal frame.
export function pipeline(gl, economy = false, code = stock) {
  function shader(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  function program(vs, fs) {
    const p = gl.createProgram();
    const vertex = shader(gl.VERTEX_SHADER, vs),
      fragment = shader(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, vertex);
    gl.attachShader(p, fragment);
    gl.linkProgram(p);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const lookup = new Map();
    function uniform(name) {
      if (!lookup.has(name)) lookup.set(name, gl.getUniformLocation(p, name));
      return lookup.get(name);
    }
    return (camera, shift, dawn) => {
      gl.useProgram(p);
      if (camera) {
        gl.uniform3fv(uniform('eye'), camera.eye);
        gl.uniform3fv(uniform('fwd'), camera.forward);
        gl.uniform3fv(uniform('up'), camera.up);
        gl.uniform3fv(uniform('rightV'), camera.right);
        gl.uniform4fv(uniform('lens'), camera.lens);
        gl.uniform1f(uniform('shift'), shift ? 1 : 0);
        gl.uniform1f(uniform('dawn'), dawn ? 1 : 0);
      }
      return uniform;
    };
  }
  const sky = program(code.quadVertex, code.skyFragment),
    solid = program(code.worldVertex, code.worldFragment);
  const glow = program(code.glowVertex, code.glowFragment),
    finish = program(code.quadVertex, code.finalFragment);
  const shadow = program(code.shadowVertex, code.shadowFragment);
  function batch(sizes) {
    const vao = gl.createVertexArray(),
      buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let offset = 0,
      count = 0;
    const stride = sizes.reduce((a, b) => a + b, 0);
    sizes.forEach((size, index) => {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride * 4, offset * 4);
      offset += size;
    });
    gl.bindVertexArray(null);
    return {
      upload(mesh, dynamic = false) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, mesh.data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW, 0, mesh.length);
        count = mesh.length / stride;
      },
      draw(type = gl.TRIANGLES) {
        gl.bindVertexArray(vao);
        gl.drawArrays(type, 0, count);
        gl.bindVertexArray(null);
      },
    };
  }
  const land = batch([3, 3, 3, 1]),
    moving = batch([3, 3, 3, 1]),
    flares = batch([4, 4]);
  const maxTexture = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), economy ? 1024 : 2048);
  function target(width, height, depthOnly = false) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    function attachment(depth) {
      const tex = gl.createTexture();
      if (!tex) return null;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, depth ? gl.DEPTH_COMPONENT24 : gl.RGBA8, width, height);
      const filter = depth && !depthOnly ? gl.NEAREST : gl.LINEAR;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (depthOnly) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      }
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        depth ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        tex,
        0,
      );
      return tex;
    }
    const depth = attachment(true);
    const color = depthOnly ? null : attachment(false);
    if (depthOnly) {
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
    if (!depth || (!depthOnly && !color) || gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('No framebuffer');
    return {
      fb,
      color,
      depth,
      attach(tex) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        this.color = tex;
      },
      addColor() {
        this.color = attachment(false);
      },
      destroy() {
        gl.deleteFramebuffer(fb);
        gl.deleteTexture(depth);
        gl.deleteTexture(this.color);
      },
    };
  }
  const sun = target(maxTexture, maxTexture, true);
  // Stock land is opaque. Shift, dawn and station focus change its color,
  // never its geometry or fragment depth. Keep just one shared depth attachment.
  const variants = new Map();
  let viewpoint, capacity;
  function clearVariants() {
    for (const tex of variants.values()) if (tex !== cache.color) gl.deleteTexture(tex);
    variants.clear();
  }
  let cache,
    output,
    w,
    h,
    dirty = true;
  function setSize(x, y) {
    if (x === w && y === h) return;
    w = gl.canvas.width = x;
    h = gl.canvas.height = y;
    clearVariants();
    // At most six stops x two lighting modes, allocated on demand. Limit
    // extra RGBA8 storage to 40 MiB. Larger views keep only a recent pair.
    const slots = Math.floor((40 * 1024 * 1024) / (4 * w * h));
    capacity = economy || code !== stock ? 1 : slots >= 11 ? 12 : Math.min(2, 1 + slots);
    cache?.destroy();
    output?.destroy();
    cache = target(w, h);
    output = target(w, h);
    dirty = true;
  }
  function bake(mesh) {
    land.upload(mesh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sun.fb);
    gl.viewport(0, 0, maxTexture, maxTexture);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    shadow();
    land.draw();
    gl.disable(gl.POLYGON_OFFSET_FILL);
    dirty = true;
  }
  function reuse(cam, shift, dawn, focus) {
    if (capacity === 1) return false;
    const key = [cam.width, cam.height, cam.eye, cam.lens, cam.forward, cam.right, cam.up].join('/');
    if (dirty || viewpoint !== key) {
      clearVariants();
      viewpoint = key;
    }
    const light = [shift, dawn, ...focus].join('/');
    gl.bindFramebuffer(gl.FRAMEBUFFER, cache.fb);
    const hit = variants.get(light);
    if (hit) {
      variants.delete(light);
      cache.attach(hit);
    } else if (variants.size === capacity) {
      const oldest = variants.keys().next().value;
      cache.attach(variants.get(oldest));
      variants.delete(oldest);
    } else if (variants.size) {
      const prior = cache.color;
      cache.addColor();
      // An optional allocation failure restores the original one-color path.
      if (!cache.color || gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteTexture(cache.color);
        cache.attach(prior);
        clearVariants();
        capacity = 1;
        return false;
      }
    }
    variants.set(light, cache.color);
    return !!hit;
  }
  function scene(cam, shift, dawn, focus, dynamic, lights, redraw) {
    const world = () => {
      const u = solid(cam, shift, dawn);
      gl.uniform2fv(u('focus'), focus);
      gl.bindTexture(gl.TEXTURE_2D, sun.depth);
      gl.enable(gl.DEPTH_TEST);
    };
    gl.viewport(0, 0, w, h);
    if ((redraw || dirty) && !reuse(cam, shift, dawn, focus)) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, cache.fb);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      sky(cam, shift, dawn);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      world();
      land.draw();
      dirty = false;
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, cache.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, output.fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, output.fb);
    world();
    moving.upload(dynamic, true);
    moving.draw();
    const u = glow(cam, shift, dawn);
    gl.uniform1f(u('pixels'), (cam.focal * w) / cam.width);
    const data = new Float32Array(lights.length + dynamic.lights.length);
    data.set(lights);
    data.set(dynamic.lights, lights.length);
    flares.upload({ data, length: data.length }, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    flares.draw(gl.POINTS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    if (economy) {
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      return;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const end = finish();
    gl.uniform2f(end('px'), 1 / w, 1 / h);
    gl.bindTexture(gl.TEXTURE_2D, output.color);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return { setSize, bake, scene };
}
