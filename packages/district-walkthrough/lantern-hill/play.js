'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const control=action=>document.querySelector('[data-act="'+action+'"]');
  const {names,charts,drills,run,proof,places}=Trials;
  let game=Trials.initial();
  let visiting=false;
  const goals={
    studio:'Trace a missed sailing',ledger:'Find the bottleneck',forge:'Match three public examples',
    predict:'Choose a plate',day:'Compare matched runs',night:'Find a collision',
    sort:'Plan the mixed loads',rule:'Choose a routing rule',audit:'Check every route',
    craft:'Name the ferry',tower:'Record a limitation',home:'Review the improvement'
  };
  const stations=['Studio','Forge','Observatory'];
  const receipt=el('receipt');
  const sample=el('tower').querySelector('.ticket');
  function review() {
    const report=Hill.receipt(game.hill);
    receipt.open=false;
    el('changes').replaceChildren();
    el('score').textContent='';
    el('receiptTitle').textContent='Local test receipt';
    if(!report || !['tower','home'].includes(game.phase)) return;
    for(const example of report.cases) {
      const row=el('changes').insertRow();
      row.insertCell().textContent='“'+example.input+'”';
      row.insertCell().textContent=example.before;
      row.insertCell().textContent=example.after;
    }
    el('score').textContent=report.score;
    el('receiptTitle').textContent='Local receipt · '+report.score;
    if(game.phase==='tower') sample.before(receipt);
    else el('reviewCopy').append(receipt);
  }
  function preview() {
    const state=game.hill;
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
  function add(parent,tag,text,style='') {
    const node=document.createElement(tag);
    if(style) node.className=style;
    node.textContent=text;
    parent.append(node);
    return node;
  }
  function button(parent,id,title,detail,pressed,fn) {
    const b=add(parent,'button','');
    b.dataset.act=id;
    if(typeof pressed==='boolean') b.setAttribute('aria-pressed',String(pressed));
    add(b,'strong',title);
    if(detail) add(b,'span',detail);
    b.onclick=fn;
    return b;
  }
  function note(id,text) { el(id+'Note').textContent=text; }
  function clockLine(parent,title,amount,maximum) {
    add(parent,'p',title+' · '+amount+' ticks');
    const meter=add(parent,'meter','');
    meter.max=maximum;
    meter.value=amount;
    meter.setAttribute('aria-label',title+' in ticks');
  }
  function table(parent,caption,headers,values) {
    const grid=add(parent,'table','','grid');
    grid.createCaption().textContent=caption;
    const header=grid.createTHead().insertRow();
    for(const text of headers) add(header,'th',text);
    const body=grid.createTBody();
    for(const row of values) {
      const tr=body.insertRow();
      for(const text of row) tr.insertCell().textContent=text;
    }
  }
  function details(parent,title) {
    const d=add(parent,'details','');
    add(d,'summary',title);
    return d;
  }
  function compare(parent,key,modes) {
    const {name,limit}=charts[key];
    const entries=modes.map(mode=>run(key,mode));
    const rows=entries.map(entry=>[names[entry.mode],entry.passed+'/'+entry.rows.length]);
    if(limit) rows.forEach((row,i)=>row.push(entries[i].cost+'',entries[i].ok?'Pass':'Miss'));
    const heading=limit?name+' · '+limit+' ticks max':name+' · Accuracy only';
    table(parent,heading,limit?['Press','Exact','Ticks','Result']:['Press','Exact'],rows);
    const log=details(parent,'Inspect '+name.split(' · ')[0]+' orders');
    for(const [index,item] of entries[0].rows.entries()) {
      const line=add(log,'div','','manifest');
      add(line,'strong','“'+item.input+'”');
      add(line,'p','Needed · '+item.want);
      for(const entry of entries) {
        const r=entry.rows[index];
        const time=limit?' · '+r.ticks+(r.pass?'':' + 4')+' ticks':'';
        add(line,'p',names[entry.mode]+' · '+r.actual+time+(r.pass?' ✓':' ×'),r.pass?'ok':'miss');
      }
    }
  }
  function ledger() {
    const result=run('day','old');
    const clock=el('clock');
    clock.replaceChildren();
    clockLine(clock,'First prints',result.printing,result.cost);
    clockLine(clock,'Rework',result.rework,result.cost);
  }
  function day() {
    const board=el('dayBoard');
    board.replaceChildren();
    el('nominee').textContent='You backed '+names[game.pick]+'. Swift saves six ticks over Atlas here. Does it hold up in fog?';
    for(const key of ['public','day']) compare(board,key,['old','quick','wide']);
  }
  function pair(index) {
    game=Trials.change(game,'pin',index);
    for(const [i,b] of [...el('pairs').children].entries()) {
      b.setAttribute('aria-pressed',String(game.pair.includes(i)));
    }
    note('night',game.pair.length+' of 2 selected.');
  }
  function night() {
    el('verdict').textContent=game.pick==='quick'?
      'Your Swift plate lost two destinations. Find what the speed advantage hid.':
      'Your Atlas plate held up. Inspect its faster rival before trusting it on short signs.';
    el('nightBoard').replaceChildren();
    compare(el('nightBoard'),'night',['old','quick','wide']);
    el('pairs').replaceChildren();
    run('night','quick').rows.forEach(({input,actual},i)=>{
      button(el('pairs'),'pin'+i,input,actual,game.pair.includes(i),()=>pair(i));
    });
  }

  function showPlan() {
    const {wave,plan}=game;
    const key=drills[wave];
    const {limit,orders}=charts[key];
    const ready=plan.length>0;
    const container=el('orders');
    container.replaceChildren();
    const ticks=plan.reduce((time,plate)=>time+(plate==='wide'?2:1),0);
    el('capacity').textContent=ready?'Print time · '+ticks+' / '+limit+' ticks before rework':'Choose a starting plate for the load.';
    const meter=el('loadMeter');
    meter.hidden=!ready;
    meter.replaceChildren();
    for(let i=0;i<Math.max(limit,ticks);i++) add(meter,'i','',i>=ticks?'free':i>=limit?'over':'filled');
    control('cross').disabled=!ready;
    if(!ready) return;
    orders.forEach(([input,want],i)=>{
      const die=plan[i];
      const desc=wave===0?want+' · '+want.length+' characters':want;
      const b=button(container,'route'+i,input,desc,null,()=>{
        game=Trials.change(game,'switch',i);
        showPlan();
        control('route'+i).focus({preventScroll:true});
        note('sort',names[game.plan[i]]+' for '+input+'. '+el('capacity').textContent);
      });
      b.setAttribute('aria-label',input+', prints '+desc+', plate '+names[die]+'. Switch plate');
      add(b,'em',names[die],die);
    });
  }
  function sorting() {
    const {wave}=game;
    const {name,limit}=charts[drills[wave]];
    el('wave').textContent='Forge · Load '+(wave+1)+' of 3 · Synthetic';
    el('sortTitle').textContent=name.split(' · ')[0];
    const tips=[
      'Your '+names[game.pick]+' plate is loaded. Switch individual signs. Swift fits 12 characters in 1 tick. Atlas fits any length in 2.',
      'Count printed characters, including dashes. Twelve fits Swift exactly. The crew has one spare tick if you need it.',
      'A tight crossing. Double spaces and punctuation can shrink when printed. Save Atlas for signs too long for Swift.'
    ];
    el('sortHint').textContent=tips[wave]+' Deliver six exact signs within '+limit+' ticks.';
    showPlan();
  }
  function rule() {
    el('challenge').textContent=game.attempts?
      'You have seen First light. This rerun uses the same six orders. Limit 8 ticks.':
      'Your three loads arrived. Commit a rule before seeing First light, a new six-sign route with an eight-tick deadline.';
    const box=el('lessons');
    box.replaceChildren();
    add(box,'small','Your three synthetic loads');
    for(const r of game.logs) add(box,'p',charts[r.key].name.split(' · ')[0]+' · '+r.passed+'/6 in '+r.cost+' ticks');
    const tips={
      quick:'Always use the quickest plate.',
      wide:'Always use the full width.',
      raw:'Use Atlas when the original title exceeds 12 characters.',
      fit:'Use Atlas when the finished address exceeds 12 characters.'
    };
    el('rules').replaceChildren();
    for(const key of Trials.rules) {
      button(el('rules'),'rule'+key,names[key],tips[key],null,()=>act('choose',key));
    }
  }
  function audit() {
    const trial=proof(game.rule);
    const last=trial.races.at(-1).after;
    el('auditLabel').textContent='Observatory · Synthetic '+(game.attempts===1?'first attempt':'replay');
    el('auditTitle').textContent=trial.won?'First light clears':'A ferry held back';
    const reason={
      quick:'Short plates still clipped long names.',
      wide:'Correct lettering, but six wide prints cost 12 ticks.',
      raw:'Extra spaces made two short signs look long. Inspect the finished addresses.',
      fit:'Measuring after the repair keeps full names and avoids unnecessary wide prints.'
    };
    el('auditSummary').textContent=names[game.rule]+' printed '+last.passed+'/6 exactly in '+last.cost+' ticks. '+reason[game.rule];
    const board=el('auditBoard');
    board.replaceChildren();
    compare(board,'dawn',['old',game.rule]);
    const previous=details(board,'Inspect the earlier checks');
    for(const key of ['public','day','night']) compare(previous,key,['old',game.rule]);
    control('inspect').hidden=!trial.won;
    control('revise').classList.toggle('gold',!trial.won);
  }
  function craft() {
    const specimen=Trials.specimen(game.pieces);
    const labels=['First word','Separator','Last word'];
    game.pieces.forEach((choice,i)=>{
      const word=Trials.typecase[i][choice];
      const b=control('piece'+i);
      b.replaceChildren();
      add(b,'span',labels[i]);
      add(b,'strong',word);
      b.setAttribute('aria-label',labels[i]+' · '+word+' · Next piece');
    });
    const card=el('sampleCard');
    card.replaceChildren();
    add(card,'small','Title gauge · '+names[specimen.raw]);
    add(card,'p','“'+specimen.title+'” · '+specimen.title.length);
    add(card,'small','Print gauge · '+names[specimen.fit]);
    add(card,'p',specimen.print+' · '+specimen.print.length);
    const lengths=specimen.title.length+' before, '+specimen.print.length+' after. ';
    note('craft',lengths+(specimen.different?'The print gauge saves a tick.':'Both choose '+names[specimen.raw]+'. Try another combination.'));
  }
  function home() {
    const example=Trials.specimen(game.pieces);
    el('newSign').textContent=example.print;
    el('naming').textContent='Your ferry “'+example.title+'” sails as '+example.print+'. That sign is a separate example outside the score.';
    const parent=el('results');
    parent.replaceChildren();
    const final=proof(game.rule).races.slice(1);
    const total=field=>final.reduce((sum,r)=>sum+r[field].cost,0);
    const sum=add(parent,'div','','ticket');
    add(sum,'small','Three synthetic routes · '+(game.attempts>1?'Replayed audit':'First attempt'));
    add(sum,'h3',(total('before')-total('after'))+' ticks recovered');
    add(sum,'p',total('before')+' → '+total('after')+' fictional ticks. All 18 first prints match on the new press. No live savings are measured.');
    const notes=details(parent,'Read your expedition log');
    add(notes,'p','You backed '+names[game.pick]+'. Swift clipped two pier names. You brought back the '+names[game.rule]+' rule.');
    for(const item of game.logs) add(notes,'p',charts[item.key].name+' · '+item.rows.map(r=>names[r.plate]).join(', ')+' · '+item.cost+' ticks');
    for(const r of final) compare(notes,r.before.key,['old',game.rule]);
  }
  const renderers={ledger,day,night,sort:sorting,rule,audit,craft,home};
  function display(id,place,focus=true) {
    const {phase}=game;
    const map=el('walk');
    map.dataset.stage=String(place);
    const views=['20 196 267 172','343 110 304 196','648 22 328 210'];
    el('town').setAttribute('viewBox',visiting?views[place]:'0 0 1000 610');
    map.dataset.phase=phase;
    map.dataset.loads=String(game.logs.length);
    map.dataset.visit=String(visiting);
    const homeward=phase==='home';
    for(const panel of document.querySelectorAll('article>section')) panel.hidden=panel.id!==id;
    for(const [i,b] of [...el('stops').children].entries()) {
      if(i===place) b.setAttribute('aria-current','location');
      else b.removeAttribute('aria-current');
    }
    el('milestone').textContent=visiting?'Explore · '+stations[place]:
      'Leg '+(Object.keys(goals).indexOf(phase)+1)+' / '+Object.keys(goals).length;
    el('objective').textContent=visiting?'Return to '+stations[places[phase]]+' to continue':goals[phase];
    el('townDesc').textContent='The tram is at the '+stations[place]+'. '+(homeward?
      'Both ferries and the rail lights are on.':game.logs.length+' of 3 practice deliveries complete.');
    if(!focus) return;
    const heading=el(id).querySelector('h2');
    heading.focus({preventScroll:true});
    if(matchMedia('(max-width: 960px)').matches) heading.scrollIntoView({block:'center'});
    else map.scrollIntoView({block:'start'});
  }
  function visit(index) {
    const tips=[
      ['Glass Studio','Read the crew’s specification. Four out of six signs need a second pass, at four ticks each.','Protect the original print order. Adjusting the answer key hides the jam.'],
      ['Copper Forge','Trim edge dashes and merge repeated ones. The plate receives this finished address.','Swift holds 12 characters including dashes. Atlas needs two ticks and holds the whole line.'],
      ['Star Observatory','Two different destinations must never share an address. Compare entire signs and flag missing letters.','A first attempt opens a chart unseen in this run. Retrying it is practice. Neither is evidence of live performance.']
    ];
    visiting=true;
    const [name,clue,detail]=tips[index];
    el('landmarkTitle').textContent=name;
    el('clue').textContent=clue;
    el('fieldData').textContent=detail;
    control('resume').textContent='Resume · '+goals[game.phase]+' →';
    display('landmark',index);
  }
  function arrive() {
    visiting=false;
    for(const line of document.querySelectorAll('.note')) line.textContent='';
    preview();
    review();
    renderers[game.phase]?.();
    display(game.phase,places[game.phase]);
  }
  function act(action,arg) {
    if(action.startsWith('piece')) {
      game=Trials.change(game,'piece',Number(action.slice(-1)));
      return craft();
    }
    if(action.startsWith('visit')) return visit(Number(action.slice(-1)));
    if(action==='resume') {
      visiting=false;
      display(game.phase,places[game.phase]);
      return;
    }
    const previous=game;
    const preload=action==='loadQuick'||action==='loadWide';
    game=preload?Trials.change(game,'load',action==='loadQuick'?'quick':'wide'):Trials.change(game,action,arg);
    if(action==='restart' && previous.phase==='home') {
      for(const id of ['pairs','orders','newSign','dayBoard','nightBoard','auditBoard','sampleCard','naming','results']) {
        el(id).replaceChildren();
      }
      for(const disclosure of document.querySelectorAll('details')) disclosure.open=false;
    }
    if(game.phase!==previous.phase || game.wave!==previous.wave) return arrive();
    if(preload) {
      showPlan();
      note('sort',el('capacity').textContent);
    }
    if(action==='cross' && game.plan.length) {
      const result=run(drills[game.wave],'manual',game.plan);
      const miss=result.rows.find(r=>!r.pass);
      note('sort',miss?'Clipped to “'+miss.actual+'”. Try Atlas for '+miss.input+'.':
        'All six match, but you used '+result.cost+' ticks. Move a short sign to Swift.');
    }
    if(action==='stamp') {
      const sample=Trials.specimen(game.pieces);
      note('craft',sample.print.length>12?'The printed address is still long. Shorten a word.':'Try adding punctuation or using a longer word. The extra separators will collapse.');
    }
    if(action==='rewrite') note('studio','The crew still needs ship-it. Trace the delay before making more signs.');
    if(action==='speed') note('ledger','Four reprints cost 16 ticks. First prints cost 12. Which takes longer?');
    if(action==='trace') note('night','Find identical printed text on two different orders. Compare the ends.');
    if(action==='claim') note('tower','Look again. The press dropped a letter. Three passing examples cannot settle every name.');
    if(action==='select') {
      el('brief').focus();
      el('brief').select();
      note('home','Use Copy or Ctrl/Cmd+C. Nothing has been sent.');
    }
    if(['trim','join','test'].includes(action)) {
      const passed=preview();
      let text=passed+' of 3 match in the preview.';
      if(action==='test' && !game.hill.checked) {
        text+=game.hill.trim?' Check the two dashes between words.':' Look at both ends of the sign.';
      }
      if(game.hill.checked) {
        text='All three local checks passed. Fit a plate for the Sunset trial.';
        control('carry').focus();
      }
      note('forge',text);
    }
  }
  for(const b of document.querySelectorAll('[data-act]')) b.onclick=()=>act(b.dataset.act);
  for(const link of document.querySelectorAll('.links a')) {
    link.target='_blank';
    link.rel='noopener noreferrer';
  }
  display('studio',0,false);
})();
