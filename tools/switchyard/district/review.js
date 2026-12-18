// Only this review entry drives the local renderer fixture.
(() => {
  const $ = selector => document.querySelector(selector);
  const render = SwitchyardDistrict.mount($('#district'));
  const inputs = [...document.querySelectorAll('input')];
  const [signal, yard, spoken] = inputs;
  const run = $('#run');
  const inspect = $('#inspect');
  inspect.onclick = () => {
    const drive = document.querySelectorAll('[data-view]')[1];
    drive.click();
    drive.focus({preventScroll:true});
    $('#district').scrollIntoView({block:'start'});
  };
  let advance;
  const print = lamp => lamp ? lamp.yard + ' · ' + (lamp.glyph === '▲' ? '▲ Go' : '■ Hold') + ' · ' + lamp.label : '—';
  function explain(result) {
    if (!result) return 'Every request currently builds a lamp. Inspect the queue for repeats.';
    if (!result.proof.complete) return 'Running · 6 of 12 compared. Inspect the first six or finish the batch.';
    if (result.state === 'proven') return 'Proven · ' + (12 - result.builds) +
      ' fewer builds. Signal, yard and spoken cues match. The lift is unlocked in this simulation.';
    const f = result.faults;
    const errors = [];
    if (f.isolated) errors.push('Wrong yard at #' + f.isolated);
    if (f.correct) errors.push('Wrong signal at #' + f.correct);
    if (f.accessible) errors.push('Wrong spoken cue at #' + f.accessible);
    return 'Rejected · ' + (errors.join('. ') || 'No builds saved') + '. Change the matching fields and retry.';
  }
  function show(result) {
    if (result) {
      const { state, id, proof, index, builds } = result;
      render({ state, id, proof, index, builds });
    } else render(null);
    inspect.hidden = !result?.proof.complete;
    run.textContent = advance ? 'Finish comparison' : result ? 'Run again' : 'Run comparison';
    document.querySelectorAll('.meter').forEach((meter,i)=>{
      const n = result && (i ? result.builds : result.index);
      meter.querySelector('progress').value = n || 0;
      meter.querySelector('output').textContent = n ? n+' builds' : '—';
    });
    $('#notice').textContent = explain(result);
    const rows = LampBench.tape.map(([area,aspect,label],i)=>{
      const row = document.createElement('tr');
      const pair = result?.ledger[i];
      const expected = area+' · '+(aspect === 'Go' ? '▲ Go' : '■ Hold')+' · '+label;
      const actual = print(pair?.next);
      const wrong = pair && actual !== expected;
      if (wrong) row.className = 'mismatch';
      for (const value of [i+1,expected,(wrong?'Mismatch · ':'')+actual]) {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
      return row;
    });
    $('tbody').replaceChildren(...rows);
  }
  run.addEventListener('click',()=>{
    if (advance) {
      const final = advance(12);
      advance = null;
      show(final);
    } else {
      advance = LampBench.open([yard.checked, signal.checked, spoken.checked]);
      show(advance(6));
    }
  });
  function clear() { advance = null; show(null); }
  for (const input of inputs) input.addEventListener('change',clear);
  $('#reset').addEventListener('click',()=>{
    signal.checked = true;
    yard.checked = spoken.checked = false;
    clear();
  });
  clear();
})();
