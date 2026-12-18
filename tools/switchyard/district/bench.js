// Local renderer fixture for review, not a game rule or a source of authority.
// The cache key is the replacement. Both sides produce the same type of lamp.
(function (scope) {
  const rows = [
    ['East','Hold','Wait at Intake'], ['East','Hold','Wait at Intake'],
    ['West','Hold','Wait at Intake'], ['West','Hold','Wait at Intake'],
    ['West','Go','Proceed to Dynamo'], ['West','Go','Proceed to Dynamo'],
    ['East','Go','Proceed to Dynamo'], ['East','Go','Proceed to Dynamo'],
    ['East','Go','North platform'], ['East','Go','North platform'],
    ['East','Hold','North platform'], ['East','Hold','North platform']
  ].map(Object.freeze);
  const tape = Object.freeze(rows);
  function build([yard, signal, label]) {
    return Object.freeze({ yard, glyph:signal === 'Go' ? '▲' : '■', label });
  }
  function open(fields) {
    const picks = [...fields];
    const id = 'intake/1/' + picks.map(Number).join('');
    const cache = new Map();
    const faults = { correct:null, isolated:null, accessible:null };
    let builds = 0, index = 0;
    const ledger = [];
    function run(limit) {
      while (index < Math.min(limit, tape.length)) {
        const row = tape[index++];
        const stock = build(row);
        const key = JSON.stringify(row.filter((_, i) => picks[i]));
        if (!cache.has(key)) {
          if (cache.size === 4) cache.delete(cache.keys().next().value);
          cache.set(key, build(row));
          builds++;
        }
        const next = cache.get(key);
        if (stock.glyph !== next.glyph) faults.correct ??= index;
        if (stock.yard !== next.yard) faults.isolated ??= index;
        if (stock.label !== next.label) faults.accessible ??= index;
        ledger.push({ stock, next });
      }
      const complete = index === tape.length;
      const proof = { id, complete, pinned:true, budget:cache.size <= 4 && builds <= index,
        improved:builds < index, correct:!faults.correct, isolated:!faults.isolated,
        accessible:!faults.accessible };
      const state = !complete ? 'running' :
        Object.values(proof).includes(false) ? 'rejected' : 'proven';
      return { id, proof, state, builds, index, faults:{...faults}, ledger:ledger.slice() };
    }
    return run;
  }
  scope.LampBench = Object.freeze({ open, tape });
})(globalThis);
