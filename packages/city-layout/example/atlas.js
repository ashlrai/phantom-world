import { CELL, layoutCity, toMap2D, describeCity, walkingRoute } from '../src/index.js';
import { SEED, rehearsal } from './rehearsal.js';

const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const svgNS = 'http://www.w3.org/2000/svg';
const tone = state => ['failed', 'held'].includes(state) ? 'warning'
  : ['passed', 'open', 'finished', 'published'].includes(state) ? 'ok'
  : state === 'unknown' ? 'quiet' : 'active';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function icon(stage) {
  const svg = document.createElementNS(svgNS, 'svg');
  const use = document.createElementNS(svgNS, 'use');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#' + stage);
  svg.append(use);
  return svg;
}

let city, map, current, active;

function line(points, style) {
  const polyline = document.createElementNS(svgNS, 'polyline');
  polyline.setAttribute('points', points.map(p => [p.x, p.y].join(',')).join(' '));
  polyline.setAttribute('class', 'walk ' + style);
  $('lines').append(polyline);
}

function showDistrict(district, index = 0) {
  current = district;
  const dx = current.x - CELL.width / 2;
  const dy = current.y - 48;
  const lookup = new Map(current.stops.map(s => [s.id, s]));
  $('district-index').textContent = 'District ' + pad(map.districts.indexOf(current) + 1);
  $('district').textContent = current.id;
  $('location').textContent = 'Row ' + (current.row + 1) + ' / Col ' + (current.column + 1);
  $('lines').replaceChildren();
  $('lines').setAttribute('viewBox', [dx, dy, CELL.width, 92].join(' '));
  for (const path of map.paths) {
    const start = lookup.get(path.from), end = lookup.get(path.to);
    if (!start || !end) continue;
    if (path.kind === 'test-loop') line(path.points, 'loop');
    else if (map.causes.some(c => c.from === path.from && c.to === path.to)) line(path.points, 'causal');
    else {
      line(path.points, 'outer');
      line(path.points, 'inner');
    }
  }

  $('stops').replaceChildren();
  current.stops.forEach((stop, i) => {
    const button = el('button', 'stop');
    button.setAttribute('aria-label', stop.summary);
    button.style.left = (stop.x - dx) * 100 / CELL.width + '%';
    button.style.top = (stop.y - dy) * 100 / 92 + '%';
    const disc = el('span', 'disc');
    disc.append(icon(stop.stage));
    const signal = el('span', 'signal', stop.state);
    signal.dataset.tone = tone(stop.state);
    button.append(disc, el('span', 'stop-label', stop.name), signal);
    button.addEventListener('click', () => inspect(i));
    $('stops').append(button);
  });
  for (const button of $('grid').children) {
    button.setAttribute('aria-pressed', String(button.dataset.id === current.id));
  }
  active = null;
  inspect(index);
}

function addTrace(label, stop) {
  const button = el('button', 'trace-row');
  const content = el('span');
  content.append(el('span', 'small', label), stop.name + ' · ' + stop.state);
  const arrow = el('span', null, '→');
  arrow.setAttribute('aria-hidden', 'true');
  button.append(content, arrow);
  button.addEventListener('click', () => {
    const index = current.stops.indexOf(stop);
    inspect(index);
    $('stops').children[index].focus();
  });
  $('trace').append(button);
}

function inspect(index) {
  const selected = current.stops[index];
  const start = active ?? current.stops[0];
  const route = walkingRoute(city, start.id, selected.id);
  active = selected;
  [...$('stops').children].forEach((b, i) => b.setAttribute('aria-pressed', String(index === i)));
  $('station-index').textContent = 'Station ' + pad(index + 1) + ' / 05';
  $('station').textContent = selected.name;
  $('state').textContent = selected.status;
  $('state').dataset.tone = tone(selected.state);
  $('target').textContent = current.revision ?? 'Unknown';
  $('record').textContent = selected.evidenceId ? selected.evidenceId + ' / ' + selected.revision : 'None supplied';
  $('source').textContent = city.source.sourceId + ' / ' + city.source.freshness;
  $('trace').replaceChildren(el('h3', null, 'Evidence trail'));
  const cause = selected.causeId && current.stops.find(s => s.evidenceId === selected.causeId);
  const effects = current.stops.filter(s => s.causeId && s.causeId === selected.evidenceId);
  if (cause) addTrace('Reported cause', cause);
  effects.forEach(s => addTrace('Reported effect', s));
  if (!cause && !effects.length) {
    $('trace').append(el('p', null, 'No current causal link is available for this station.'));
  }
  const steps = [start.name, ...route.map(s => current.stops.find(stop => stop.id === s.to).name)];
  $('route').textContent = route.length ? steps.join(' → ') : 'At ' + selected.name + '.';
  $('notice').textContent = current.id + '. ' + selected.summary + ' On foot. ' + steps.join(' to ') + '.';
}

function loadScene() {
  city = layoutCity(rehearsal($('scene').value), SEED);
  map = toMap2D(city);
  $('grid').replaceChildren();
  $('grid').style.gridTemplateColumns = 'repeat(' + city.bounds.columns + ', minmax(0, 1fr))';
  for (const district of [...map.districts].sort((a, b) => a.row - b.row || a.column - b.column)) {
    const button = el('button', 'district-btn');
    button.dataset.id = district.id;
    button.style.gridRow = district.row + 1;
    button.style.gridColumn = district.column + 1;
    button.setAttribute('aria-label', district.label);
    button.append(el('span', 'cell-id', 'D' + pad(map.districts.indexOf(district) + 1)),
      el('span', 'district-name', district.id));
    button.addEventListener('click', () => {
      showDistrict(district);
      $('stops').children[0].focus();
    });
    $('grid').append(button);
  }
  $('city-summary').textContent = 'Select one of ' + map.districts.length + ' districts to visit its switchyard.';
  $('rail-guide').textContent = 'Upstream → downstream · ' + city.source.freshness + ' projection';
  $('rails').replaceChildren();
  for (const rail of map.rails) {
    const li = el('li');
    li.append(el('span', 'project', rail.from + ' → ' + rail.to + (rail.cycle ? ' (cycle)' : '')),
      el('span', 'link-id', rail.evidenceId));
    $('rails').append(li);
  }
  $('seed').textContent = 'Layout v1 / Seed v' + city.seed.version + ' · ' + city.seed.value;
  $('text').textContent = describeCity(city);
  showDistrict(map.districts.find(d => d.id === 'foundry'), $('scene').value === 'mismatch' ? 2 : 3);
}

$('scene').addEventListener('change', loadScene);
loadScene();
