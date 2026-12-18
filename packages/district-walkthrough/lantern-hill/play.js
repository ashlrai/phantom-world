'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const control=action=>document.querySelector('[data-act="'+action+'"]');
  const panels=['studio','forge','tower','home'];
  const stops=[...el('stops').children];
  let state=Hill.initial();
  const receipt=el('receipt');
  const sample=el('tower').querySelector('.ticket');
  function review() {
    const report=Hill.receipt(state);
    receipt.open=false;
    el('changes').replaceChildren();
    el('score').textContent='';
    el('receiptTitle').textContent='Local test receipt';
    if(!report) return;
    for(const example of report.cases) {
      const row=el('changes').insertRow();
      row.insertCell().textContent='“'+example.input+'”';
      row.insertCell().textContent=example.before;
      row.insertCell().textContent=example.after;
    }
    el('score').textContent=report.score;
    el('receiptTitle').textContent='Local receipt · '+report.score;
    if(state.stage===2) sample.before(receipt);
    else el('reviewCopy').append(receipt);
  }
  function preview() {
    const {rows,passed}=Hill.inspect(state);
    el('rows').replaceChildren();
    for(const {want,actual,pass} of rows) {
      const row=el('rows').insertRow();
      row.insertCell().textContent=actual;
      row.insertCell().textContent=want;
      row.insertCell().textContent=pass?'Yes':'No';
      row.className=pass?'matched':'missing';
    }
    for(const key of ['join','trim']) control(key).setAttribute('aria-pressed',String(state[key]));
    control('test').hidden=state.checked;
    control('carry').hidden=!state.checked;
    el('sign').textContent=state.stage===0?'--ship-it--':rows[2].actual;
    el('probe').textContent=Hill.slug('Café',state.join,state.trim);
    return passed;
  }
  function arrive() {
    el('walk').dataset.stage=String(state.stage);
    for(const [i,id] of panels.entries()) {
      el(id).hidden=i!==state.stage;
      el(id+'Note').textContent='';
    }
    stops.forEach((stop,i)=>{
      stop.firstElementChild.textContent=state.stage>i?'✓':String(i+1);
      if(i===state.stage || (state.stage===3 && i===0)) stop.setAttribute('aria-current','step');
      else stop.removeAttribute('aria-current');
    });
    preview();
    review();
    el(panels[state.stage]).querySelector('h2').focus({preventScroll:true});
    el('walk').scrollIntoView({block:'nearest'});
    if(el('walk').getBoundingClientRect().top<0) el('walk').scrollIntoView({block:'start'});
  }
  function act(action) {
    const before=state.stage;
    state=Hill.step(state,action);
    if(before!==state.stage) return arrive();
    if(action==='rewrite') el('studioNote').textContent='The ferry crew still needs ship-it. Keep their order and fix the press.';
    if(action==='claim') el('towerNote').textContent='Look again. The press dropped a letter. Three passing examples cannot settle every name.';
    if(action==='select') {
      el('brief').focus();
      el('brief').select();
      el('homeNote').textContent='Use Copy or Ctrl/Cmd+C. Nothing has been sent.';
    }
    if(['trim','join','test'].includes(action)) {
      const passed=preview();
      let note=passed+' of 3 match in the preview.';
      if(action==='test' && !state.checked) {
        note+=state.trim?' Check the two dashes between words.':' Look at both ends of the sign.';
      }
      if(state.checked) {
        note='All three local checks passed. Take the results up the hill.';
        control('carry').focus();
      }
      el('forgeNote').textContent=note;
    }
  }
  for(const button of document.querySelectorAll('[data-act]')) button.onclick=()=>act(button.dataset.act);
  for(const link of document.querySelectorAll('.links a')) {
    link.target='_blank';
    link.rel='noopener noreferrer';
  }
})();
