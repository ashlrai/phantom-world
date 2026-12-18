import { compare } from './projection.js';

// FNV-1a over the validated ASCII vocabulary. Used for layout variety only.
export function mix(seed, key) {
  let h = 2166136261;
  for (const c of 'city/1|' + seed.value + '|' + key) {
    h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  }
  return h >>> 0;
}

// Iterative Kosaraju. Neither a long dependency chain nor a cycle uses recursion.
function components(ids, out, incoming) {
  const seen = new Set(), finish = [];
  for (const root of ids) {
    if (seen.has(root)) continue;
    seen.add(root);
    const stack = [{ id: root, next: 0 }];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const successors = out.get(top.id);
      if (top.next === successors.length) {
        finish.push(top.id);
        stack.pop();
      } else {
        const id = successors[top.next++];
        if (seen.has(id)) continue;
        seen.add(id);
        stack.push({ id, next: 0 });
      }
    }
  }

  const owner = new Map(), groups = [];
  for (const root of finish.reverse()) {
    if (owner.has(root)) continue;
    const group = { ids: [], rank: 0, before: new Set(), after: new Set() };
    const stack = [root];
    owner.set(root, group);
    while (stack.length) {
      const id = stack.pop();
      group.ids.push(id);
      for (const next of incoming.get(id)) {
        if (owner.has(next)) continue;
        owner.set(next, group);
        stack.push(next);
      }
    }
    group.ids.sort(compare);
    group.key = group.ids[0];
    group.cyclic = group.ids.length > 1 || out.get(root).includes(root);
    groups.push(group);
  }
  return { groups, owner };
}

export function clusterGraph(projects, links, seed) {
  const ids = projects.map(p => p.id);
  const out = new Map(ids.map(id => [id, []]));
  const incoming = new Map(ids.map(id => [id, []]));
  for (const link of links) {
    out.get(link.from).push(link.to);
    incoming.get(link.to).push(link.from);
  }

  // Kosaraju emits source groups first. A single pass assigns longest-path
  // ranks in the condensation graph, keeping mutual dependencies together.
  const { groups, owner } = components(ids, out, incoming);
  for (const link of links) {
    const a = owner.get(link.from), b = owner.get(link.to);
    if (a === b) continue;
    a.after.add(b);
    b.before.add(a);
  }
  for (const group of groups) {
    for (const next of group.after) next.rank = Math.max(next.rank, group.rank + 1);
    group.order = mix(seed, 'component/' + group.key);
  }

  // Keep each weak component contiguous along the walking spine. Put isolated
  // projects on shared platforms of at most eight, never inventing links.
  const seen = new Set(), clusters = [], isolated = [];
  const byRank = (a, b) => a.rank - b.rank || a.order - b.order || compare(a.key, b.key);
  for (const root of groups) {
    if (seen.has(root)) continue;
    if (!root.cyclic && !root.before.size && !root.after.size) {
      isolated.push(root);
      continue;
    }
    const members = [root];
    seen.add(root);
    for (const g of members) {
      for (const next of [...g.before, ...g.after]) {
        if (seen.has(next)) continue;
        seen.add(next);
        members.push(next);
      }
    }
    clusters.push({ kind: 'linked', projects: members.sort(byRank).flatMap(g => g.ids) });
  }
  isolated.sort(byRank);
  for (let i = 0; i < isolated.length; i += 8) {
    clusters.push({ kind: 'platform', projects: isolated.slice(i, i + 8).map(g => g.key) });
  }
  clusters.sort((a, b) => b.projects.length - a.projects.length || compare(a.projects[0], b.projects[0]));
  return { clusters, owner };
}
