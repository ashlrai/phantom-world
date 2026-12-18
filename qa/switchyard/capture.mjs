// Adapters can export full observations at each checkpoint. Intern only identical
// records so that later copies cannot hide a changed head, note or origin.
import { isDeepStrictEqual } from 'node:util';

const format = 'switchyard.inline.v1';
const surfaces = ['scene', 'text', 'timeline'];

function transform(frames, view, note) {
  if (!Array.isArray(frames)) throw new Error('Expected an array of observations');
  for (const [i, frame] of frames.entries()) {
    const path = 'frames[' + i + ']';
    const notes = (items, where) => {
      if (!Array.isArray(items)) throw new Error(where + ' — expected an array of notes');
      return items.map(item => note(item, where));
    };
    for (const id of ['A', 'B']) {
      const client = frame?.[id];
      if (!client || typeof client !== 'object') throw new Error(path + '.' + id + ' — missing client');
      for (const key of surfaces) {
        if (client[key] !== null) client[key] = view(client[key], path + '.' + id + '.' + key);
      }
      client.notes = notes(client.notes, path + '.' + id + '.notes');
    }
    frame.retained = notes(frame.retained, path + '.retained');
  }
}

export function compact(capture) {
  if (capture?.format !== format) return capture;
  const { format: _, ...run } = structuredClone(capture);
  if ('views' in run || 'handoffs' in run) throw new Error('Mixed inline and indexed capture formats');
  const views = new Map();
  const handoffs = new Map();
  function intern(map, key, value, path) {
    if (typeof key !== 'string' || !key) throw new Error(path + ' — missing record identity');
    if (map.has(key) && !isDeepStrictEqual(map.get(key), value)) {
      throw new Error(path + ' — same identity has conflicting observations');
    }
    map.set(key, value);
    return key;
  }
  transform(run.frames,
    (value, path) => intern(views, value?.freshness === 'fresh' ? value.revision : value?.freshness, value, path),
    (value, path) => {
      const { id, ...note } = value ?? {};
      return intern(handoffs, id, note, path);
    });
  return { ...run, views: Object.fromEntries(views), handoffs: Object.fromEntries(handoffs) };
}

// Call after verifying the indexed capture. Useful as a recording format example.
export function expand(capture) {
  const { views, handoffs, ...run } = structuredClone(capture);
  transform(run.frames, key => ({ ...views[key] }), id => ({ id, ...handoffs[id] }));
  return { format, ...run };
}
