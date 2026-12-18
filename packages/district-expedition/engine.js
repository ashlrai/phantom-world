'use strict';
const Harbor = (() => {
  const fixture = typeof module === 'undefined' ? HarborFixture : require('./district.js');
  function freeze(value) {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }

  const { sites, rows, columns, replay } = freeze(fixture);
  const bridges = [];
  const routes = sites.map(() => ({}));
  function connect(lines, forward, reverse) {
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i];
        routes[a][forward] = b;
        routes[b][reverse] = a;
        bridges.push([a, b]);
      }
    }
  }
  connect(rows, 'east', 'west');
  connect(columns, 'south', 'north');
  freeze(routes);
  freeze(bridges);

  const valid = id => Number.isInteger(id) && id >= 0 && id < sites.length;
  const initial = () => Object.freeze({ at: 0, lights: 0, retry: false });
  const lit = (state, id) => valid(id) && Boolean(state.lights & (1 << id));
  const count = state => sites.filter((_, i) => lit(state, i)).length;
  const finished = state => count(state) === sites.length && state.at === 0;

  // All inputs are local choices. No score, work receipt or arbitrary URL input.
  function step(state, type, value) {
    if (type === 'answer') {
      if (lit(state, state.at) || ![0, 1].includes(value)) return state;
      const correct = sites[state.at].answer === value;
      const lights = correct ? state.lights | (1 << state.at) : state.lights;
      return Object.freeze({ at: state.at, lights, retry: !correct });
    }
    let at;
    if (type === 'travel') at = value;
    if (type === 'walk' && typeof value === 'string') at = routes[state.at][value];
    if (!valid(at) || at === state.at) return state;
    return Object.freeze({ at, lights: state.lights, retry: false });
  }

  // Breadth-first search gives a short, deterministic suggestion, including
  // a route back to the Engine House when the last lantern is lit.
  function next(state) {
    const queue = [state.at];
    for (const id of queue) {
      if (!lit(state, id)) return id;
      for (const other of Object.values(routes[id])) {
        if (!queue.includes(other)) queue.push(other);
      }
    }
    return 0;
  }

  function source(id) {
    if (!valid(id)) throw new RangeError('Unknown location');
    const { slug, head } = sites[id];
    const repository = 'https://github.com/ashlrai/' + slug;
    return { repository, pinned: repository + '/blob/' + head + '/README.md' };
  }
  return Object.freeze({ sites, routes, bridges, replay, initial, lit, count, finished, step, next, source });
})();
if (typeof module !== 'undefined') module.exports = Harbor;
