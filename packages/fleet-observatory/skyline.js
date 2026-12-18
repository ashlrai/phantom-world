/* Original SVG skyline for the local example. Only the three lamp signals carry data. */
'use strict';

const ObservatorySky = (() => {
  const svgNS = 'http://www.w3.org/2000/svg';
  const stations = [[0.17, 0.49], [0.48, 0.30], [0.83, 0.49]];

  function draw(svg, nodes) {
    const w = svg.clientWidth, h = svg.clientHeight;
    if (!w || !h) return;
    const compact = w < 620;
    const scale = Math.min(1, w / 890);
    const horizon = h * 0.78;
    let seed = 9087;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const root = document.createDocumentFragment();
    function add(type, props, parent = root) {
      const node = document.createElementNS(svgNS, type);
      for (const [key, value] of Object.entries(props)) node.setAttribute(key, String(value));
      parent.append(node);
      return node;
    }
    function rect(x, y, width, height, fill, opacity = 1) {
      if (width > 0 && height > 0) add('rect', { x, y, width, height, fill, opacity });
    }
    function path(d, fill, stroke = 'none', width = 1, opacity = 1) {
      add('path', { d, fill, stroke, 'stroke-width': width, opacity });
    }
    function circle(cx, cy, r, fill, opacity = 1) {
      add('circle', { cx, cy, r, fill, opacity });
    }
    const defs = add('defs', {});
    function gradient(id, stops, radial = false) {
      const g = radial ? add('radialGradient', { id }, defs)
        : add('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      for (const [offset, color, opacity = 1] of stops) {
        add('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }, g);
      }
    }
    gradient('dusk', [[0, '#222d59'], [0.34, '#6c5483'], [0.58, '#e3797b'],
      [0.75, '#ffb073'], [1, '#523a5d']]);
    gradient('halo', [[0, '#fff29e', 0.72], [0.36, '#ffb25c', 0.50], [1, '#ff935b', 0]], true);
    gradient('sun', [[0, '#fff7c1'], [1, '#ffbe73']]);
    gradient('shade', [[0, '#0b142d', 0], [1, '#0b142d', 0.95]]);
    rect(0, 0, w, h, 'url(#dusk)');
    const sunX = w * 0.682, sunY = h * 0.48;
    const r = Math.min(h * 0.20, w * 0.1);
    circle(sunX, sunY, r * 4.4, 'url(#halo)');
    for (let i = 0; i < w / 8; i++) {
      const x = rand() * w, y = rand() * h * 0.39;
      const size = rand() * 1.1 + 0.24;
      circle(x, y, size * 0.8, '#fff3dd', 0.3 + rand() * 0.6);
      if (i % 17 === 0) path('M' + x + ' ' + (y-3) + 'v6m-3 -3h6', 'none', '#fffeda', 0.7, 0.8);
    }
    circle(sunX, sunY, r, 'url(#sun)');
    for (let i = 0; i < 5; i++) {
      const y = sunY + r * (0.2 + i * 0.16);
      const half = Math.sqrt(r * r - (y - sunY) ** 2);
      rect(sunX - half, y, half * 2, 0.8 + i * 0.35, '#f19972', 0.82);
    }

    // Wind-swept clouds and the distant ridgeline.
    for (let i = 0; i < 21; i++) {
      const x = rand() * w, y = (0.15 + rand() * 0.5) * h;
      const length = (40 + 220 * rand()) * scale;
      path('M' + x + ' ' + y + 'l' + length + ' -3 -' + length * 0.7 + ' 5z',
        '#ffd2ad', 'none', 1, 0.08 + rand() * 0.21);
    }
    let ridge = 'M0 ' + horizon;
    for (let x = 0; x <= w + 40; x += 32) {
      ridge += 'L' + x + ' ' + (h * 0.63 - Math.cos(8 * x / w) * 18 - rand() * 18);
    }
    path(ridge + 'V' + h + 'H0Z', '#915875', 'none', 1, 0.5);

    function blocks(base, depth, color, side, windows) {
      let x = -10;
      let lights = '';
      while (x < w) {
        const width = (8 + rand() * (windows ? 45 : 24)) * (0.65 + 0.4 * scale);
        const y = base - depth * (0.15 + rand() * 0.9) * (0.66 + Math.abs(x / w - 0.6));
        rect(x, y, width + 1, h - y, color);
        rect(x + width * 0.72, y, width * 0.28, h - y, side, 0.55);
        if (rand() < 0.52) {
          rect(x + 3, y - 4, width * 0.5, 5, color);
          rect(x + 6, y - 10, 1, 9, color);
        }
        if (windows) {
          for (let dx = 4; dx < width * 0.68; dx += 6) {
            for (let dy = 6; dy < Math.min(78, h - y); dy += 7) {
              if (rand() < 0.29) lights += 'M' + (x + dx).toFixed(1) + ' ' + (y + dy).toFixed(1) + 'h2.6v2h-2.6z';
            }
          }
        }
        x += width;
      }
      path(lights, '#ffd497', 'none', 1, 0.66);
    }
    blocks(h * 0.76, h * 0.25, '#855172', '#9e617c', false);
    blocks(h * 0.85, h * 0.29, '#4d4068', '#795174', true);

    // A rail viaduct and a small electric train in the middle distance.
    const deck = h * 0.76;
    for (let x = 0; x < w; x += 62) {
      path('M' + x + ' ' + deck + 'v44q2 -40 31 -37q29 -3 31 37v-44Z', '#292d52');
      rect(x - 3, deck, 6, h - deck, '#292d52');
      rect(x - 0.8, deck - 17, 1.6, 16, '#43345c');
      path('M' + x + ' ' + (deck - 17) + 'q31 5 62 0', 'none', '#43345c', 0.8);
    }
    rect(0, deck, w, 5, '#1e2745');
    rect(0, deck + 1, w, 1, '#e99475');
    const carWidth = compact ? 28 : 44;
    for (let i = 0; i < (compact ? 2 : 4); i++) {
      const x = w * 0.555 + (carWidth + 2) * i;
      add('rect', { x, y: deck - 12, width: carWidth, height: 11, rx: 3, fill: '#362e51' });
      rect(x + 1, deck - 4, carWidth - 2, 1.5, '#fb936e');
      for (let j = 4; j < carWidth - 4; j += 6) rect(x + j, deck - 10, 4, 3.7, '#ffe2a8');
    }
    blocks(h * 1.04, h * 0.32, '#1d284a', '#333057', true);

    // Towers stay in fixed locations. Their neutral silhouettes survive source loss.
    for (const [i, [fx, fy]] of stations.entries()) {
      const x = w * fx, y = h * fy;
      const n = nodes.find(row => row.id === i + 1);
      const signal = n?.reachable === true ? '#77ffdc' : n?.reachable === false ? '#ffc585' : '#c2bfd6';
      const radius = compact ? 15 : 25;
      const dark = '#111e39';
      const rim = '#4b486d';
      path('M' + x + ' ' + y + 'L' + (x - 9) + ' ' + (y + 52) + 'h18Z', dark);
      for (let j = 0; j < 4; j++) rect(x - 3 - j, y + j * 7 + 10, 6 + 2 * j, 1, '#9d7d91');
      for (const side of [-1, 1]) {
        path('M' + x + ' ' + (y + 28) + 'l' + side * (radius + 10) + ' 76',
          'none', dark, 1.5);
      }
      const top = y + 44;
      if (i === 0) {
        rect(x - radius, top + 9, radius * 2, h - top, dark);
        path('M' + (x - radius - 7) + ' ' + (top + 9) + 'l' + (radius + 7) + ' -17 ' + (radius + 7) + ' 17Z', dark);
        for (let k = 0; k < 4; k++) rect(x - radius + k * radius / 2 + 2, top + 13, radius / 2 - 4, 8, '#ffc389');
      } else if (i === 1) {
        rect(x - radius * 0.6, top + 5, radius * 1.2, h - top, dark);
        for (let j = 0; j < 3; j++) {
          rect(x - radius + j * 4, top - j * 4, radius * 2 - j * 8, 4, dark);
        }
        for (let k = -1; k <= 1; k++) rect(x + k * radius * 0.34 - 1.5, top + 6, 3, 31, '#ffd99f');
        rect(x - radius, top + 42, radius * 2, h - top, dark);
      } else {
        rect(x - radius * 0.65, top + 10, radius * 1.3, h - top, dark);
        circle(x, top + 9, radius * 0.81, dark);
        rect(x - radius, top + 8, radius * 2, 7, dark);
        rect(x - radius * 0.85, top + 10, radius * 1.7, 2, '#de9079');
      }
      rect(x - radius - 6, top + 58, 2 * radius + 12, h - top, dark);
      for (let k = -1; k <= 1; k++) {
        rect(x + k * radius * 0.45 - 1, top + 63, 2, 45, rim);
        rect(x + k * radius * 0.45 - 1, top + 63, 2, 10 + k * 5, '#dda48a');
      }
      circle(x, y, 19, signal, 0.13);
      circle(x, y, 11, dark, 0.7);
      add('circle', { cx: x, cy: y, r: 10, fill: 'none', stroke: signal, 'stroke-width': 1.2 });
      circle(x, y, 4.8, signal);
    }

    // Near rooftops frame the view. Window light is decorative, never a data mark.
    blocks(h * 1.15, h * 0.30, '#101c36', '#192440', true);
    rect(0, h * 0.76, w, h * 0.24, 'url(#shade)');
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.replaceChildren(root);
  }
  return Object.freeze({ draw });
})();
