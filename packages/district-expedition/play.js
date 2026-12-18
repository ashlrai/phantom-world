'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const { sites, routes, count, lit, finished, next, source, step, replay } = Harbor;
  let state = Harbor.initial();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const paint = HarborArt.scene($('ocean'));
  const order = HarborFixture.rows.flat();
  const signs = [], stops = [], meter = [], arrows = {};
  const number = id => String(order.indexOf(id) + 1).padStart(2, '0');
  const current = (button, here) => {
    if (here) button.setAttribute('aria-current','location');
    else button.removeAttribute('aria-current');
  };

  function add(parent, tag, text = '') {
    const element = document.createElement(tag);
    element.textContent = text;
    $(parent).append(element);
    return element;
  }

  for (const id of order) {
    const jump = add('sites', 'button');
    const label = document.createElement('span');
    const badge = document.createElement('b');
    const name = document.createElement('em');
    const compact = document.createElement('small');
    name.textContent = sites[id].name;
    compact.textContent = number(id);
    label.append(badge, name, compact);
    jump.append(label);
    jump.onclick = () => act('travel', id);
    const stop = add('stops', 'button', number(id) + ' · ' + sites[id].name);
    const marker = document.createElement('span');
    stop.append(marker);
    stop.onclick = () => {
      $('directory').close();
      act('travel', id);
      $('station').focus();
    };
    signs[id] = { jump, badge };
    stops[id] = { stop, marker };
    meter[id] = add('meter','i');
  }
  const icons = { west: '←', north: '↑', south: '↓', east: '→' };
  for (const [direction, icon] of Object.entries(icons)) {
    const button = add('walk','button',icon);
    button.onclick = () => act('walk', direction);
    arrows[direction] = button;
  }

  let frame;
  function renderMap(from) {
    cancelAnimationFrame(frame);
    if (from === state.at || reduced.matches) {
      paint(state);
      return;
    }
    const start = performance.now();
    function walk(time) {
      const t = Math.max(0, (time - start) / 610);
      if (t >= 1 || reduced.matches) paint(state);
      else {
        paint(state, from, t);
        frame = requestAnimationFrame(walk);
      }
    }
    frame = requestAnimationFrame(walk);
  }

  function renderTravel() {
    for (const id of order) {
      const here = id === state.at;
      const status = lit(state,id) ? 'Lit' : 'Unlit';
      const {jump, badge} = signs[id];
      const {stop, marker} = stops[id];
      current(jump, here);
      current(stop, here);
      badge.textContent = here ? '◆' : '';
      if (lit(state,id)) badge.textContent = '✓';
      badge.hidden = !badge.textContent;
      jump.setAttribute('aria-label', `${number(id)} ${sites[id].name}, ${status}. Fast travel to ${sites[id].place}`);
      marker.textContent = (here ? 'Here · ' : '') + status;
      meter[id].classList.toggle('on',lit(state,id));
    }
    for (const [dir, button] of Object.entries(arrows)) {
      const to = routes[state.at][dir];
      button.disabled = to === undefined;
      const destination = button.disabled ? 'no bridge' : 'to ' + sites[to].name;
      button.title = `Walk ${dir} ${destination}`;
      button.setAttribute('aria-label',button.title);
    }
  }

  function mission(all, home) {
    if (home) return 'You made it home. Expedition complete.';
    if (all) return 'Return home to Phantom’s Engine House.';
    return 'Match each project to its job, then return home.';
  }

  function destination(all, home) {
    if (home) return 'Review project list';
    if (all) return 'Return to Phantom →';
    return 'Travel to ' + sites[next(state)].name + ' →';
  }

  function render(from) {
    const {at,retry} = state;
    const site = sites[at];
    const done = lit(state,at);
    const all = count(state) === sites.length;
    const home = finished(state);
    renderMap(from);
    renderTravel();
    HarborArt.portrait($('portrait'),at);
    $('count').textContent = count(state) + ' / 10 lit';
    $('goal').textContent = all ? 'All ten lanterns lit!' : 'Light all ten lanterns.';
    $('instruction').textContent = mission(all,home);
    $('place').textContent = number(at) + ' / ' + site.place + (at === 0 ? ' · Home' : '');
    $('name').textContent = site.name;
    $('job').textContent = site.job;
    $('match').hidden = done;
    $('lit').hidden = !done;
    $('retry').hidden = !retry;
    $('one').lastElementChild.textContent = site.tasks[0];
    $('two').lastElementChild.textContent = site.tasks[1];
    $('thanks').textContent = home ? 'Welcome home, keeper. All ten jobs matched.' : '✓ Lantern lit · ' + site.role;
    $('next').textContent = destination(all,home);
    let progress = retry ? $('retry').textContent : site.job;
    if (done) progress = $('thanks').textContent;
    $('status').textContent = `${site.name}, ${site.place}. ${progress}. ${$('count').textContent}. ${$('instruction').textContent}`;
  }

  function act(command, value) {
    const previous = state;
    const active = document.activeElement;
    state = step(state, command, value);
    if (state === previous) return;
    render(command === 'walk' ? previous.at : state.at);
    if ($('match').contains(active) && $('match').hidden) $('next').focus({preventScroll:true});
    if (active === $('next') && $('lit').hidden) $('one').focus({preventScroll:true});
    if (active.disabled) signs[state.at].jump.focus({preventScroll:true});
  }

  function receipt() {
    const site = sites[state.at];
    const links = source(state.at);
    $('subject').textContent = site.name + ' · ' + site.place;
    $('description').textContent = site.job;
    $('revision').textContent = `ashlrai/${site.slug} · Public snapshot at ${site.head.slice(0,12)}`;
    $('readme').href = links.pinned;
    $('source').href = links.repository;
    $('history').hidden = state.at !== 0;
    $('events').textContent = `PR #${replay.pr} · ${replay.opened.slice(0,10)} UTC. Check ${replay.check.id} passed at ${replay.check.completed_at.slice(11,19)}. Merged to ${replay.publication.base} at ${replay.publication.merged_at.slice(11,19)}.`;
    HarborArt.portrait($('closeup'),state.at);
    $('record').showModal();
  }

  function directory() { $('directory').showModal(); }
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.querySelector('button').onclick = () => dialog.close();
  }
  $('help').onclick = () => $('guide').showModal();
  $('list').onclick = directory;
  $('receipt').onclick = receipt;
  $('one').onclick = () => act('answer',0);
  $('two').onclick = () => act('answer',1);
  $('next').onclick = () => finished(state) ? directory() : act('travel',next(state));

  const keys = new Map([
    ['arrowup','north'], ['arrowleft','west'], ['arrowright','east'], ['arrowdown','south'],
    ['w','north'], ['a','west'], ['s','south'], ['d','east']
  ]);
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    if (!$('keys').checked && !key.startsWith('arrow')) return;
    if (keys.has(key)) {
      event.preventDefault();
      if (!event.repeat) act('walk', keys.get(key));
      return;
    }
    if (event.repeat) return;
    if (key === '1' || key === '2') act('answer', Number(key)-1);
    if (key === 'm') directory();
    if (key === 'r') receipt();
    if (key === '?') $('guide').showModal();
  });
  render(state.at);
})();
