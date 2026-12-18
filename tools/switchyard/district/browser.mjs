// Desktop and phone tests use only the included files. No server required.
import { foundryPanel } from './panel.mjs';
import { fromWorkshop } from './workshop.mjs';
import { chromium } from 'playwright-core';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFile, mkdtemp, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('.',import.meta.url));
const output=await mkdtemp(join(tmpdir(),'signal-foundry-'));
console.log('Review files',output);
const html=execFileSync(process.execPath,[root+'portable.mjs'],{maxBuffer:8<<20,encoding:'utf8'});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',
  args:['--disable-webgl','--disable-background-networking','--mute-audio']});
const errors=[];
async function page(width,source=true,control=false){
  const p=await browser.newPage({viewport:{width,height:width===320?640:900},
    reducedMotion:width===320?'reduce':'no-preference',hasTouch:width===320,
    offline:true,serviceWorkers:'block'});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120))});
  await p.route('**/*',async r=>{
    const {origin,pathname}=new URL(r.request().url());
    if(origin!=='http://127.0.0.1'||r.request().method()!=='GET'){
      errors.push('unexpected network request');return r.abort();
    }
    const name=pathname.slice(1);
    if(name==='index.html'&&!source)return r.fulfill({contentType:'text/html',body:html});
    if(!/^(index\.html|district\.css|review\.css|district\.js|bench\.js|review\.js|public\/mark\.svg|plates\/[012]-[0123](-small)?\.webp)$/.test(name)){
      errors.push(name);return r.abort();
    }
    const contentType={js:'application/javascript',html:'text/html',css:'text/css',webp:'image/webp',svg:'image/svg+xml'}[name.split('.').pop()];
    let body=await readFile(root+(name==='public/mark.svg'?'../../../':'')+name);
    if(control&&name==='district.js'){
      const code=body.toString();
      assert.ok(code.includes('i !== camera * 4 + stage'));
      body=code.replace('i !== camera * 4 + stage','i !== camera * 4');
    }
    return r.fulfill({contentType,body});
  });
  await p.goto('http://127.0.0.1/index.html');
  assert.deepEqual(errors,[]);
  const actual=await p.evaluate(async()=>{
    const images=[...document.querySelectorAll('[data-lens] img')];
    await Promise.all(images.map(i=>i.decode()));
    return [images.length,new Set(images.map(i=>i.naturalWidth)).size,images[0].naturalWidth,
      !!document.createElement('canvas').getContext('webgl2'),matchMedia('(prefers-reduced-motion: reduce)').matches];
  });
  assert.deepEqual(actual,[12,1,width===320?720:1600,false,width===320]);
  return p;
}
async function exercise(width,source){
  const p=await page(width,source);
  const press=async selector=>{
    const target=p.locator(selector);
    if(width===320)await target.tap();
    else {await target.focus();await p.keyboard.press('Enter')}
  };
  const verify=async(phase,lens=0)=>{
    const check=await p.evaluate(()=>{
      const live=[...document.querySelectorAll('[data-lens] img')].filter(i=>!i.hidden);
      const buttons=[...document.querySelectorAll('button:not([hidden]),label,summary')];
      return [document.querySelector('#district').dataset.phase,live.length,
        [...document.querySelectorAll('[data-lens] img')].indexOf(live[0]),
        document.documentElement.scrollWidth<=innerWidth,document.getAnimations().length,
        buttons.every(b=>b.getBoundingClientRect().height>=44)];
    });
    assert.deepEqual(check,[['Waiting','Running','Rejected','Proven'][phase],1,lens*4+phase,true,0,true]);
  };
  const shot=async name=>{if(source)await p.screenshot({path:output+'/'+name+'-'+width+'.png',fullPage:true})};
  await verify(0);await shot('waiting');
  await press('#run');await verify(1);await shot('running');
  assert.match(await p.locator('[data-receipt]').textContent(), /No result yet/);
  await press('#run');await verify(2);await shot('rejected');
  assert.match(await p.locator('#notice').textContent(),/Wrong yard at #3/);
  assert.match(await p.locator('[data-receipt]').textContent(), /Isolation, Accessibility.*12 → 2/);
  await press('summary');
  assert.ok(await p.locator('tr.mismatch').count()>0);
  await verify(2);
  await press('summary');
  for(const i of [2,3]){
    if(width===320)await press('label:nth-of-type('+i+')');
    else {await p.locator('input').nth(i-1).focus();await p.keyboard.press('Space')}
  }
  await verify(0);
  await press('#run');await verify(1);await press('#run');await verify(3);await shot('proven');
  assert.match(await p.locator('#notice').textContent(),/6 fewer builds/);
  assert.match(await p.locator('[data-receipt]').textContent(), /All six checks passed.*12 → 6/);
  await press('#inspect');await verify(3,1);await shot('drive');
  if(width===320)await press('button[data-view]:last-child');
  else await p.keyboard.press('ArrowRight');
  await verify(3,2);await shot('intake');
  await press('#reset');await verify(0,2);
  await press('#run');
  if(width===320)await press('label:nth-of-type(2)');
  else {await p.locator('input').nth(1).focus();await p.keyboard.press('Space')}
  await verify(0,2);
  await p.emulateMedia({reducedMotion:width===320?'no-preference':'reduce'});
  await verify(0,2);
  // Exercise the read-only boundary independently of review controls.
  await p.evaluate(() => {
    const root = document.querySelector('#district');
    const copy = root.cloneNode(true);
    document.body.replaceChildren(copy);
    const render = SwitchyardDistrict.mount(copy);
    const {id, proof, state:result, index, builds} = LampBench.open([true,true,true])(12);
    const good = { id, proof, state:result, index, builds };
    const images = [...copy.querySelectorAll('img')];
    const check = (state, label, detail) => {
      render(state);
      if (copy.querySelector('[data-state]').textContent !== label ||
          !copy.querySelector('[data-receipt]').textContent.includes(detail)) throw Error(label);
    };
    check(good,'Proven','12 → 6');
    check({...good, proof:{...good.proof,id:'other'}},'Unverified','withheld');
    check({...good, state:'running'},'Running','No result');
    for (const [snapshot,label] of [
      [{...good,stale:true},'Stale'], [{state:'unknown'},'Unknown'],
      [{...good,source:'historical'},'Historical replay'],
      [{...good,state:'running',current:false},'Stale'],
      [{...good,state:'running',status:'unknown'},'Unknown']
    ]) {
      check(snapshot,label,'No current gameplay receipt');
      if (copy.querySelector('[data-source]').textContent !== 'Current state unknown') throw Error('source');
      for (const button of copy.querySelectorAll('[data-view]')) {
        button.click();
        if (images.findIndex(i=>!i.hidden)%4!==0 || copy.dataset.phase!=='Waiting' ||
          /unlocked|12 →|Running|Proven|live/i.test(copy.innerText) || document.getAnimations().length) {
          throw Error('inactive view retained proof or motion');
        }
      }
    }
    if (document.documentElement.scrollWidth>innerWidth) throw Error('narrow receipt overflow');
  });
  await shot('unknown');
  await p.close();assert.deepEqual(errors,[]);
  console.log('PASS',width,source?'source':'portable','all four states, three lenses, proof reset, no WebGL');
}
async function workshop(width) {
  const { markup, css, script } = await foundryPanel();
  const p = await browser.newPage({ viewport:{width,height:720}, offline:true,
    serviceWorkers:'block',hasTouch:width===320,reducedMotion:width===320?'reduce':'no-preference' });
  p.on('request', r => { if (!r.url().startsWith('data:')) errors.push('External request'); });
  p.on('pageerror', e => errors.push(e.message));
  await p.setContent('<!doctype html><html lang="en"><style>'+css+'</style>'+markup+
    '<script>'+script+'</script></html>');
  await p.evaluate(async()=>{
    await Promise.all([...document.images].map(img=>img.decode()));
    window.preview = SwitchyardDistrict.mount(document.querySelector('#district'));
  });
  const id='intake/1/111';
  const proof={id,complete:true,pinned:true,budget:true,improved:true,correct:true,isolated:true,accessible:true};
  const result={id,state:'proven',proof};
  for (const [activeId,receipt,expected] of [
    [id,result,'Proven'], ['other',result,'Stale'], [id,null,'Waiting'],
    [id,result,'Proven'], [id,{...result,proof:{...proof,id:'old'}},'Unknown'],
    [id,{...result,proof:{...proof,accessible:false}},'Rejected'],
    [id,{...result,state:'historical'},'Historical replay'], [id,{...result,state:'unknown'},'Unknown'],
    [id,result,'Proven'], [id,{...result,stale:true},'Stale']
  ]) {
    await p.evaluate(s=>window.preview(s),fromWorkshop(activeId,receipt));
    const label=await p.locator('[data-state]').textContent();
    assert.equal(label,expected);
    if(width===320)await p.locator('[data-view]').nth(1).tap();
    else {await p.locator('[data-view]').first().focus();await p.keyboard.press('ArrowRight')}
    assert.equal(await p.locator('[data-view]').nth(1).getAttribute('aria-pressed'),'true');
    const facts=await p.evaluate(()=>[document.getAnimations().length,document.documentElement.scrollWidth<=innerWidth,
      document.querySelector('[data-receipt]').textContent,
      [...document.images].findIndex(im=>!im.hidden)%4]);
    assert.deepEqual(facts.slice(0,2),[0,true]);
    if(expected==='Proven'){
      assert.equal(facts[3],3);
      assert.match(facts[2],/six checks passed/);
    }else{
      assert.ok([0,2].includes(facts[3]));
      assert.match(facts[2],/^Offline/);
      assert.doesNotMatch(facts[2],/unlocked|passed/);
    }
  }
  await p.close();
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'Workshop panel, identity, missing, stale, rejected and historical states');
}
const pairs=[];
async function time(width,pair,control){
  const p=await page(width,true,control);
  await p.evaluate(()=>{
    window.records=[];
    document.querySelector('#run').focus();
    addEventListener('keydown',e=>{
      if(e.key!=='Enter'||!e.isTrusted)return;
      const t=e.timeStamp;
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        window.records.push([performance.now()-t,document.querySelector('#district').dataset.phase]);
      }));
    },true);
  });
  for(let i=0;i<24;i++){
    if(i===12){
      await p.evaluate(()=>{
        for(const input of document.querySelectorAll('input:not(:checked)'))input.click();
        document.querySelector('#run').focus();
      });
    }
    await p.keyboard.press('Enter');
    await p.waitForFunction(n=>window.records.length===n,i+1);
  }
  const rows=await p.evaluate(()=>window.records);
  assert.deepEqual(rows.map(r=>r[1]),Array.from({length:24},(_,i)=>i%2===0?'Running':i>=12?'Proven':'Rejected'));
  const visible=await p.evaluate(()=>[...document.querySelectorAll('[data-lens] img')].findIndex(i=>!i.hidden));
  assert.equal(visible,control?0:3);
  pairs.push({width,pair,control,rows});
  await p.close();
}
try{
  for(const width of [1366,320]){
    for(const pair of [0,1])for(const control of pair?[false,true]:[true,false])await time(width,pair,control);
  }
  const scores=[1366,320].map(width=>{
    const [baseline,trial]=[true,false].map(c=>pairs.filter(g=>g.width===width&&g.control===c)
      .flatMap(g=>g.rows.map(r=>r[0])).sort((a,b)=>a-b)[45]);
    return {width,baseline,trial,pass:trial<=50&&trial<=baseline+16.67};
  });
  console.log(scores);
  await writeFile(output+'/paired.json',JSON.stringify({version:browser.version(),scores,pairs},null,2));
  for(const width of [1366,320])for(const source of [true,false])await exercise(width,source);
  for (const width of [1366,320]) await workshop(width);
  assert.ok(scores.every(s=>s.pass));
}finally{await browser.close()}
