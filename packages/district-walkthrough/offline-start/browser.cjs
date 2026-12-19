'use strict';
const assert=require('node:assert/strict');
const {existsSync,readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const flags=process.argv.slice(2);
if(flags.some(flag=>flag!=='--extracted' && flag!=='--proof') || new Set(flags).size!==flags.length) {
  throw Error('Only --extracted and --proof are supported. Folder arguments are not accepted.');
}
function readEdition(name) {
  const built=readFileSync(resolve('Phantom-World-Offline',name));
  if(!flags.includes('--extracted')) return built;
  const extracted=readFileSync(resolve('review','Phantom-World-Offline',name));
  assert.ok(extracted.equals(built),'Extracted file differs from build: '+name);
  return extracted;
}
const base='http://127.0.0.1:38219/';
const start=base+'START.html';
const trips=['First-Shift','First-Shift-Queue','Local-Co-op','Lantern-Hill'];
const labels=['Watch First Shift','Job Queue','Local co-op setup','Lantern Hill'];
const allowed=['START.html',...trips.concat('Twin-Shift').map(name=>'Trips/'+name+'.html')];
const files=new Map(allowed.map(name=>[base+name,readEdition(name)]));
readEdition('Trips/LICENSE.txt');
const {chromium}=require('playwright');
async function fits(page) {
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page.url());
}
const job='https://github.com/ashlrai/phantom/actions/runs/50177037388/job/154739757937';
async function proof(page,name) {
  if(flags.includes('--proof')) {
    await page.screenshot({path:'Routes-'+page.viewportSize().width+'-'+name+'.png',fullPage:true});
  }
}
async function choose(page,touch,item) {
  await item.waitFor();
  if(touch) return item.tap();
  for(let n=0;n<32;n++) {
    if(await item.evaluate(el=>el===document.activeElement)) return page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
  }
  throw Error('Could not reach '+item+' using Tab');
}
async function watch(page,touch) {
  assert.equal(await page.locator('h1').textContent(),'First Shift');
  assert.equal(await page.locator('#job-state').textContent(),'Recorded only');
  await choose(page,touch,page.locator('#moment'));
  assert.equal(await page.locator('#seek').inputValue(),'42');
  assert.match(await page.locator('#reason').innerText(),/Fast gate passed.*merge/i);
  assert.match(await page.locator('#check-status').innerText(),/Offline replay, no live feed/i);
  assert.equal(await page.locator('#job-link').getAttribute('href'),job);
  assert.ok(await page.locator('#hold-proof').isVisible());
  await choose(page,touch,page.locator('#close'));
}
async function queue(page,touch) {
  assert.equal(await page.locator('h1').textContent(),'Job queue');
  assert.equal(await page.locator('#record').getAttribute('aria-pressed'),'true');
  await choose(page,touch,page.locator('#stop-gate'));
  assert.match(await page.locator('#station').innerText(),/Fast gate · Passed/i);
  assert.equal(await page.locator('#source').getAttribute('href'),job);
  assert.match(await page.locator('#details').innerText(),/current activity unknown/i);
  await choose(page,touch,page.locator('#close'));
}
async function practice(page,touch) {
  assert.equal(await page.locator('h1').textContent(),'Local co-op setup');
  assert.deepEqual(await page.locator('code').allTextContents(),
    ['npm --prefix packages/twin-shift start','npm --prefix packages/twin-shift run ferry']);
  const button=name=>page.getByRole('button',{name,exact:true});
  await choose(page,touch,page.getByRole('link',{name:'Open Twin Shift'}));
  await page.waitForURL(base+'Trips/Twin-Shift.html');
  await choose(page,touch,button('Play both desks'));
  await choose(page,touch,button('Awaiting start'));
  await choose(page,touch,button('Hold here'));
  await choose(page,touch,button('Receipt book · 1/5'));
  const book=page.locator('#content');
  assert.match(await book.innerText(),/Historical public replay · No authority/);
  assert.match(await book.innerText(),/Job 154739757937 · Run 50177037388/);
  assert.match(await book.innerText(),/deployment and current activity are unknown/);
  const slip=book.locator('article');
  assert.equal(await slip.count(),1);
  assert.match(await slip.innerText(),/Intake.*100/);
  assert.match(await slip.innerText(),/Awaiting start.*Hold here/);
  if(touch) await proof(page,'Intake');
  await page.goBack();
  await page.waitForURL(base+'Trips/Local-Co-op.html');
  await choose(page,touch,page.locator('summary'));
  const answer=page.locator('details[open]');
  assert.ok(await answer.locator('p').last().isVisible());
  if(touch) await proof(page,'Explanation');
  assert.match(await answer.innerText(),/job was queued.*no start receipt/);
  assert.match(await answer.innerText(),/game receipt.*cannot start a job, approve a merge or reveal current activity/);
  await fits(page);
}
async function hill(page,touch) {
  await choose(page,touch,page.getByRole('button',{name:'Find the delay'}));
  assert.match(await page.locator('#ledger').innerText(),/Synthetic time study/i);
  await choose(page,touch,page.getByRole('button',{name:/Cut rework at the Forge/}));
  assert.ok(await page.getByRole('heading',{name:'Tune the press'}).isVisible());
}
const finish={
  'First-Shift':watch,
  'First-Shift-Queue':queue,
  'Local-Co-op':practice,
  'Lantern-Hill':hill
};
async function run(browser,width,touch) {
  const height=width===320?568:900;
  const context=await browser.newContext({offline:true,serviceWorkers:'block',hasTouch:touch,
    viewport:{width,height},reducedMotion:'reduce'});
  try {
    const page=await context.newPage();
    page.setDefaultTimeout(4500);
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120));});
    await context.route('**/*',r=>{
      const url=r.request().url();
      requests.push(url);
      if(!files.has(url)) {
        errors.push('Unexpected request '+url);
        return r.abort();
      }
      return r.fulfill({body:files.get(url),contentType:'text/html; charset=utf-8'});
    });
    for(const [i,trip] of trips.entries()) {
      requests.length=0;
      await page.goto(start);
      await fits(page);
      const destination=base+'Trips/'+trip+'.html';
      const card=page.getByRole('link',{name:new RegExp('^'+labels[i])});
      const box=await card.boundingBox();
      assert.ok(box.width>=44 && box.height>=44 && box.y>=0 && box.y+box.height<=height,trip+JSON.stringify(box));
      if(flags.includes('--proof') && i===0 && touch) await page.screenshot({path:'Routes-'+width+'.png'});
      if(touch) await card.tap();
      else {
        for(let step=0;step<=i;step++) await page.keyboard.press('Tab');
        assert.ok(await card.evaluate(el=>el===document.activeElement && el.matches(':focus-visible')),trip);
        await page.keyboard.press('Enter');
      }
      await page.waitForURL(destination);
      await fits(page);
      assert.deepEqual(requests,[start,destination]);
      await finish[trip](page,touch);
      console.log(width,touch?'touch':'keyboard',labels[i],'one selection, first task complete');
      await page.goBack();
      await page.waitForURL(start);
      await card.waitFor();
      assert.equal(await page.getByRole('link').count(),trips.length);
    }
    await page.emulateMedia({forcedColors:'active'});
    const cdp=await context.newCDPSession(page);
    await cdp.send('Page.setFontSizes',{fontSizes:{standard:32}});
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).fontSize),'32px');
    await fits(page);
    assert.equal(context.pages().length,1);
    assert.deepEqual(errors,[]);
  } finally {await context.close();}
}
(async()=>{
  const executablePath=process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  const browser=await chromium.launch({headless:true,executablePath});
  try {
    console.log('Chromium',browser.version());
    for(const width of [320,1280]) for(const touch of [true,false]) await run(browser,width,touch);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
