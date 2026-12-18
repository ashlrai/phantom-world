'use strict';
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const {existsSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');

const url='http://127.0.0.1:38150/Lantern-Hill.html';
const html=execFileSync(process.execPath,[join(__dirname,'build.mjs')]);
async function layout(page) {
  const errors=await page.evaluate(()=>{
    const issues=[];
    if(document.documentElement.scrollWidth>innerWidth) issues.push('horizontal scroll');
    for(const el of document.querySelectorAll('button,summary,.project,.links a,textarea,dd,td')) {
      const {width,height}=el.getBoundingClientRect();
      if(!width) continue;
      if(el.matches('button,summary,.project,.links a') && (width<44 || height<44)) issues.push(el.outerHTML);
      if(el.scrollWidth>el.clientWidth+1) issues.push([el.innerText,width,el.scrollWidth]);
    }
    return issues;
  });
  assert.deepEqual(errors,[]);
}
async function play(browser,width,touch,reduced) {
  const errors=[],requests=[];
  const context=await browser.newContext({offline:true,hasTouch:touch,viewport:{width,height:width===320?568:900},
    reducedMotion:reduced?'reduce':'no-preference'});
  const page=await context.newPage();
  page.setDefaultTimeout(3500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  await context.route('**/*',r=>{
    requests.push(r.request().url());
    if(r.request().url()!==url || requests.length>1) return r.abort();
    return r.fulfill({body:html,contentType:'text/html; charset=utf-8'});
  });
  const find=s=>page.locator(s);
  const read=s=>find(s).textContent();
  const button=a=>find('[data-act="'+a+'"]:visible');
  const focus=async s=>assert.equal(await find(s).evaluate(e=>e===document.activeElement),true,s);
  async function act(action) {
    const element=action==='details'?find('#sources summary'):
      action==='receipt'?find('#receiptTitle'):button(action);
    if(touch) return element.tap({timeout:2000});
    for(let i=0;i<36;i++) {
      if(await element.evaluate(e=>e===document.activeElement)){
        assert.ok(await element.evaluate(e=>e.matches(':focus-visible')));
        return page.keyboard.press(action==='join'?'Space':'Enter');
      }
      await page.keyboard.press('Tab');
    }
    throw Error('Cannot reach '+action);
  }
  async function proof(name) {
    if(process.argv.includes('--proof') && reduced)
      await page.screenshot({path:'Upgrade-Trials-'+width+'-'+name+'.png',fullPage:true});
  }
  try {
    await page.goto(url);
    assert.deepEqual(errors,[]);
    assert.ok(await find('img').evaluateAll(images=>images.length===2 && images.every(i=>i.complete&&i.naturalWidth)));
    assert.equal(await read('#sign'),'--ship-it--');
    assert.equal(await find('a').count(),9);
    for(const a of await find('a').all()) {
      assert.equal(await a.getAttribute('target'),'_blank');
      assert.equal(await a.getAttribute('rel'),'noopener noreferrer');
    }
    await layout(page);
    await proof('Studio');
    for(const a of ['source','rewrite']) {
      const rect=await button(a).boundingBox();
      assert.ok(rect.y+rect.height<=page.viewportSize().height,a+' outside opening viewport at '+(rect.y+rect.height));
    }
    if(touch) {
      const rect=await find('#town').boundingBox();
      await page.touchscreen.tap(rect.x+.82*rect.width,rect.y+.23*rect.height);
    } else await act('visit2');
    assert.equal(await find('#town').getAttribute('viewBox'),'648 22 328 210');
    await proof('Field');
    assert.equal(await read('#landmarkTitle'),'Star Observatory');
    await act('resume');
    await act('rewrite');
    assert.match(await read('#studioNote'),/crew/);
    await act('source');
    await act('visit0');
    assert.equal(await read('#landmarkTitle'),'Glass Studio');
    await act('resume');
    await act('speed');
    assert.match(await read('#ledgerNote'),/16 ticks/);
    await act('reprints');
    await focus('#forge h2');
    assert.equal(await find('#car').evaluate(e=>getComputedStyle(e).transitionDuration),reduced?'0s':'0.8s');
    if(reduced) assert.equal(await page.evaluate(()=>document.getAnimations().length),0);
    await act('test');
    assert.match(await read('#forgeNote'),/1 of 3/);
    assert.ok(await button('carry').isHidden());
    await act('trim');
    assert.equal(await read('#sign'),'ship-it');
    await act('test');
    assert.match(await read('#forgeNote'),/2 of 3/);
    await layout(page);
    await act('join');
    await act('test');
    await focus('[data-act=carry]');
    await act('trim');
    assert.ok(await button('carry').isHidden());
    await act('trim');
    await act('test');
    await act('carry');
    await proof('Plates');
    await act(touch?'quick':'wide');
    await layout(page);
    await proof('Trial');
    assert.equal(await find('#pairs button').count(),0);
    await act('seal');
    await act('pin0');
    await act('pin2');
    await act('trace');
    assert.match(await read('#nightNote'),/identical/);
    await act('pin1');
    await act('pin4');
    await layout(page);
    await proof('Fog');
    await act('trace');
    assert.match(await read('#sortTitle'),/Lifeboats/);
    assert.equal(await find('#orders em').first().textContent(),touch?'Swift':'Atlas');
    await act('cross');
    assert.match(await read('#sortNote'),touch?/Clipped/:/ticks/);
    await act('loadQuick');
    await act('route2');
    await act('visit1');
    assert.equal(await read('#landmarkTitle'),'Copper Forge');
    await act('resume');
    assert.match(await read('#capacity'),/7 \/ 8/);
    await act('route5');
    await layout(page);
    await proof('Drill');
    await act('cross');
    assert.match(await read('#sortTitle'),/Bell tower/);
    await act('loadQuick');
    await act('route0');
    await act('route2');
    await act('cross');
    assert.match(await read('#sortTitle'),/Mail train/);
    await act('loadQuick');
    await act('route5');
    await act('cross');
    await layout(page);
    await proof('Rule');
    if(!touch) {
      assert.equal(await find('#auditBoard table').count(),0);
      assert.equal(await read('#newSign'),'');
    }
    if(touch) {
      await act('ruleraw');
      assert.match(await read('#auditSummary'),/10 ticks/);
      await act('revise');
    }
    await act('rulefit');
    assert.match(await read('#auditLabel'),touch?/replay/:/first attempt/);
    await layout(page);
    await proof('Audit');
    await act('inspect');
    await focus('#craft h2');
    await act('stamp');
    assert.match(await read('#craftNote'),/punctuation/);
    await act('piece0');
    await act('piece1');
    await act('piece1');
    await act('piece2');
    assert.match(await read('#craftNote'),/saves a tick/);
    await layout(page);
    await proof('Workshop');
    await act('stamp');
    await focus('#tower h2');
    assert.equal(await read('#probe'),'caf');
    await act('receipt');
    await layout(page);
    assert.deepEqual(await find('#changes tr').evaluateAll(rows=>rows.map(row=>[...row.cells].map(c=>c.textContent))),[
      ['“Phantom”','phantom','phantom'],
      ['“Hello, World!”','hello--world-','hello-world'],
      ['“  Ship it  ”','--ship-it--','ship-it']
    ]);
    await act('claim');
    assert.match(await read('#towerNote'),/dropped/);
    await act('return');
    await focus('#home h2');
    assert.equal(await read('#score'),'1/3 → 3/3 passed');
    assert.equal(await read('#sign'),'ship-it');
    assert.equal(await read('#stops [aria-current]'),'Studio');
    assert.match(await read('#results'),/46 ticks recovered/);
    assert.equal(await read('#newSign'),'moon-pier');
    assert.equal(await find('#book summary').isVisible(),true);
    if(reduced) assert.equal(await find('#launch').evaluate(e=>getComputedStyle(e).opacity),'1');
    await layout(page);
    await proof('Delivered');
    await act('receipt');
    assert.equal(await find('#home #changes tr').count(),3);
    await act('select');
    const selection=await find('#brief').evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd));
    assert.match(selection,/npm run verify/);
    assert.match(selection,/Do not commit/);
    await act('details');
    await layout(page);
    await page.emulateMedia({forcedColors:'active'});
    await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
    await layout(page);
    await act('restart');
    await focus('#studio h2');
    assert.equal(await find('#changes tr').count(),0);
    assert.equal(await find('#orders button,#pairs button,#results table').count(),0);
    assert.equal(await read('#newSign'),'');
    assert.equal(await read('#sign'),'--ship-it--');
    await layout(page);
    await act('source');
    await act('reprints');
    await layout(page);
    await act('studio');
    for(const size of [320,390,540,768,960,1024,1366]) {
      await page.setViewportSize({width:size,height:760});
      await layout(page);
    }
    assert.equal(context.pages().length,1);
    assert.deepEqual(requests,[url]);
    assert.deepEqual(errors,[]);
    console.log(width,touch?'touch':'keyboard',reduced?'reduced':'ordinary',
      '12 legs, zoom, collision, 3 loads, audit, custom sign, receipt, restart, forced colors, 2× text, no unexpected requests');
  } finally {await context.close();}
}
(async()=>{
  const executablePath=process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  const browser=await chromium.launch({headless:true,executablePath});
  try {
    console.log('Chromium '+browser.version());
    await play(browser,320,true,true);
    await play(browser,1280,false,true);
    await play(browser,320,false,false);
    await play(browser,1280,true,false);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
