'use strict';
const assert = require('node:assert/strict');
const {readFileSync, existsSync} = require('node:fs');
const {join} = require('node:path');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');
const game = require('./engine.js');

const base = 'http://127.0.0.1:37991/';
const files = new Map(['index.html','harbor.css','district.js','engine.js','play.js','art.js']
  .map(file=>[base+file,readFileSync(join(__dirname,file))]));
files.set(base+'standalone.html',execFileSync(process.execPath,[join(__dirname,'build.mjs')]));
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
async function visit(browser, name, width, height, reducedMotion) {
  const errors = [];
  const context = await browser.newContext({offline:true, serviceWorkers:'block', hasTouch:true,
    viewport:{width,height}, reducedMotion});
  const page = await context.newPage();
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', message=>{if(message.type()==='error') errors.push(message.text());});
  await context.route('**/*',route=>{
    const url=route.request().url();
    if (!files.has(url)) {
      errors.push(url);
      return route.abort();
    }
    const contentType = url.endsWith('.js') ? 'text/javascript' : url.endsWith('.css') ? 'text/css' : 'text/html';
    return route.fulfill({contentType:contentType+'; charset=utf-8',body:files.get(url)});
  });
  await page.goto(base+name);
  assert.deepEqual(errors,[]);
  return {page,context,errors};
}
async function layout(page) {
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),'page overflows');
  const targets = await page.locator('button:visible,a:visible:not(.skip)').evaluateAll(items=>items.map(el=>{
    const {width,height}=el.getBoundingClientRect();
    return {label:el.innerText,width,height};
  }));
  assert.deepEqual(targets.filter(t=>t.width<44||t.height<44),[]);
  const islands = await page.locator('#sites button').evaluateAll(buttons=>{
    const map=document.querySelector('#ocean').getBoundingClientRect();
    return buttons.map(button=>{
      const box=button.getBoundingClientRect();
      const x=box.left+box.width/2, y=box.top+box.height/2;
      return {x:(x-map.left)/map.width*1200,y:(y-map.top)/map.height*800,
        fits:button.scrollWidth<=button.clientWidth+1};
    });
  });
  assert.equal(islands.length,10);
  const order=[1,2,3,4,0,5,6,7,8,9];
  islands.forEach(({x,y,fits},i)=>{
    const site=game.sites[order[i]];
    assert.ok(Math.abs(x-site.x)<1 && Math.abs(y-site.y)<56 && fits,
      JSON.stringify({island:site.name,x,y,fits,width:page.viewportSize().width}));
  });
}

async function receipt(page,id) {
  const source=game.source(id);
  const site=game.sites[id];
  assert.equal(await page.getByRole('img',{name:site.name+' · '+site.place, exact:true}).count(),1);
  assert.equal(await page.locator('#source').getAttribute('href'),source.repository);
  assert.equal(await page.locator('#readme').getAttribute('href'),source.pinned);
  assert.equal(await page.locator('#history').isVisible(),id===0);
  assert.ok((await page.locator('#revision').innerText()).includes(game.sites[id].head.slice(0,12)));
  if(!id) assert.match(await page.locator('#events').innerText(),/#14518 .+22:53:05.+22:56:30/);
  for(const link of await page.locator('#record a:visible').all()) {
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
    assert.equal(await link.getAttribute('target'),'_blank');
  }
}
async function shot(page,name) {
  if(process.argv.includes('--proof')) await page.screenshot({path:name+'.png',fullPage:true});
}

async function keyboard(browser) {
  const {context,page,errors}=await visit(browser,'index.html',1360,900,'no-preference');
  const press=key=>page.keyboard.press(key);
  const text=id=>page.locator('#'+id).innerText();
  await layout(page);
  assert.equal(await page.getByRole('img',{name:/Ten project islands/}).count(),1);
  assert.equal(await page.getByRole('img',{name:/Engine House/}).count(),1);
  await shot(page,'Harbor-Lights');
  await press('r');
  await shot(page,'Project-Receipt');
  await press('Escape');
  await press('2');
  assert.equal(await text('count'),'0 / 10 LIT');
  assert.ok(await page.locator('#retry').isVisible());
  await press('r');
  await receipt(page,0);
  await press('d');
  assert.equal(await text('name'),'Phantom');
  await press('Escape');
  await press('m');
  assert.equal(await page.locator('#stops button').count(),10);
  await press('Tab');
  await press('Enter');
  assert.equal(await text('name'),'Phantom Secrets');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'station');
  await press('ArrowDown');
  await page.waitForFunction(()=>document.getElementById('name').innerText==='Phantom');
  await page.waitForTimeout(720);
  await page.evaluate(()=>{
    window.walkFrames=0;
    const request=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=fn=>{window.walkFrames++; return request(fn);};
  });
  const directions=['ArrowUp','ArrowRight','d','s','a','ArrowDown','ArrowLeft','a','w','d'];
  const tour=[0,1,2,3,6,5,9,8,7,4];
  for(const [i,id] of tour.entries()) {
    assert.equal(await text('name'),game.sites[id].name);
    await press('r');
    await receipt(page,id);
    await press('Escape');
    await press(String(game.sites[id].answer+1));
    assert.equal(await text('count'),(i+1)+' / 10 LIT');
    await press(directions[i]);
    if(!i) await page.waitForTimeout(700);
  }
  assert.ok(await page.evaluate(()=>window.walkFrames>10));
  await page.waitForTimeout(720);
  assert.match(await text('instruction'),/Expedition complete/);
  await shot(page,'Homecoming');
  assert.equal(await page.locator('#sites b:visible').count(),10);
  await page.reload();
  assert.equal(await text('count'),'0 / 10 LIT');
  await press('?');
  await page.locator('#keys').uncheck();
  await press('Escape');
  await press('1');
  assert.equal(await text('count'),'0 / 10 LIT');
  await page.locator('#one').focus();
  await press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'next');
  await press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'one');
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('Source: keyboard walking tour, directory, ten receipts, shortcuts, focus, homecoming and reload passed');
}

async function touch(browser) {
  const {context,page,errors}=await visit(browser,'standalone.html',390,844,'reduce');
  await layout(page);
  await shot(page,'Pocket-Harbor');
  await page.evaluate(()=>{
    window.walkFrames=0;
    const request=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=fn=>{window.walkFrames++; return request(fn);};
  });
  await page.getByRole('button',{name:/Walk east/}).tap();
  assert.equal(await page.locator('#name').innerText(),'Ashlr MD');
  assert.equal(await page.evaluate(()=>window.walkFrames),0);
  await page.locator('#list').tap();
  await page.locator('#stops button').first().tap();
  await page.locator('#receipt').tap();
  await receipt(page,1);
  await page.locator('#record button').tap();
  const order=[1,2,3,4,0,5,6,7,8,9];
  for(const [index,id] of order.entries()) {
    await page.locator('#sites button').nth(index).tap();
    assert.equal(await page.locator('#name').innerText(),game.sites[id].name);
    await page.locator(game.sites[id].answer ? '#two' : '#one').tap();
    assert.equal(await page.locator('#count').innerText(),(index+1)+' / 10 LIT');
  }
  await page.locator('#next').tap();
  assert.match(await page.locator('#instruction').innerText(),/Expedition complete/);
  await page.reload();
  for(const width of [320,360,490,520,730,850,851,1024,1280,1440]) {
    await page.setViewportSize({width,height:800});
    await layout(page);
  }
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
  for(const width of [320,768,1040,1280]) {
    await page.setViewportSize({width,height:800});
    await layout(page);
  }
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await page.emulateMedia({forcedColors:'active'});
  await page.setViewportSize({width:320,height:640});
  await layout(page);
  await page.locator('#list').tap();
  await page.locator('#stops button').last().tap();
  assert.equal(await page.locator('#name').innerText(),'Core Efficiency');
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('Standalone: touch tour, reduced motion, forced colors, doubled type and 11 viewport widths passed');
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath});
  try {
    console.log('Offline Chromium '+browser.version());
    await keyboard(browser);
    await touch(browser);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error); process.exitCode=1;});
