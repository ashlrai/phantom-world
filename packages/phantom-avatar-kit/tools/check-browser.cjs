// SPDX-License-Identifier: MIT
// Optional integration check. Use a locally provided Playwright + Chromium.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../preview.html'),'utf8');
const executablePath=process.env.CHROMIUM_PATH ||
  (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);

async function exercise(webgl) {
  const browser=await chromium.launch({executablePath,headless:true,
    args:webgl ? ['--enable-unsafe-swiftshader'] : ['--disable-webgl']});
  try {
    const page=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1370,height:884}});
    const errors=[],requests=[];
    page.on('request',request=>requests.push(request.url()));
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
    await page.setContent(html);
    const canvas=page.locator('canvas');
    const switcher=page.getByRole('switch',{name:'Reduce motion'});
    // Omit the CSS contact shadows and focus ring. Chromium re-composites
    // those pixels on keyboard focus without changing the actual models.
    const digest=async()=>{
      const r=await canvas.boundingBox();
      const clip={x:r.x+8,y:r.y+8,width:r.width-16,height:r.height*.73};
      const png=await page.screenshot({clip});
      // Changing overlays can dither the composited background by up to two
      // levels. Compare every channel so the character silhouettes must match.
      return page.evaluate(async encoded=>{
        const bytes=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0));
        const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
        const {width,height}=image;
        const ctx=new OffscreenCanvas(width,height).getContext('2d');
        ctx.drawImage(image,0,0);
        image.close();
        const frame=ctx.getImageData(0,0,width,height).data;
        const seen=window.testCaptures??=[];
        const prior=seen.findIndex(p=>{
          if(p.length!==frame.length) return false;
          for(let i=0;i<frame.length;i++) if(Math.abs(frame[i]-p[i])>2) return false;
          return true;
        });
        return prior<0?seen.push(frame)-1:prior;
      },png.toString('base64'));
    };
    const click=async v=>{
      const button=page.locator('[data-value="'+v+'"]');
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'),'true');
    };
    const action=async a=>assert.equal(await canvas.getAttribute('data-action'),a);
    const checkFrame=async()=>{
      const result=await page.evaluate(()=>{
        const c=document.querySelector('canvas'), w=c.width,h=c.height;
        const gl=c.getContext('webgl2');
        document.getElementById('home').click();
        let data;
        if(gl) {
          data=new Uint8Array(w*h*4);
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
        } else data=c.getContext('2d').getImageData(0,0,w,h).data;
        let occupied=0,edge=0;
        for(let k=3;k<data.length;k+=4) if(data[k]>128) {
          occupied++;
          const pixel=(k-3)/4,x=pixel%w,y=Math.floor(pixel/w);
          if(x===0||x===w-1||y===0||y===h-1) edge++;
        }
        return {gl:!!gl,coverage:occupied/(w*h),edge,error:gl?.getError()||0};
      });
      assert.equal(result.gl,webgl);
      assert.equal(result.edge,0,'clipped canvas');
      assert.equal(result.error,0);
      assert.ok(result.coverage>.025&&result.coverage<.75,JSON.stringify(result));
    };
    assert.equal(await switcher.getAttribute('aria-checked'),'true');
    await action('idle');
    await checkFrame();
    const base=await digest();
    await page.waitForTimeout(170);
    assert.equal(await digest(),base,'reduced still changed');
    const activity=new Set([base]);
    for(const v of ['follow','point','inspect']) {
      await click(v); await action(v); await checkFrame(); activity.add(await digest());
      assert.equal(await page.locator('.aim:visible').count(),v==='point'?2:0);
      for(const state of ['hidden','stale']) {
        await click(state); await action('idle');
        assert.equal(await page.locator('.aim:visible').count(),0);
        assert.equal(await digest(),base,'hidden target still influencing pose');
      }
      await click('visible'); await action(v);
    }
    assert.equal(activity.size,4);
    await click('idle');
    const finishes=new Set([base]);
    for(const v of ['quay','berry']) {await click(v); finishes.add(await digest())}
    assert.equal(finishes.size,3);
    await click('foundry');
    assert.equal(await digest(),base);
    for(const [v,count] of [['chief','3,024'],['human','3,344'],['pair','6,368']]) {
      await click(v);
      assert.ok((await page.locator('#budget').innerText()).includes(count));
      await checkFrame();
    }
    // Compare keyboard interaction while keeping the visible focus ring.
    await canvas.focus();
    await page.keyboard.press('Home');
    const focused=await digest();
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await digest(),focused);
    await page.keyboard.press('Home');
    assert.equal(await digest(),focused);
    await canvas.blur();
    assert.equal(await digest(),base);
    const box=await canvas.boundingBox();
    await page.mouse.move(box.x+95,box.y+150);
    await page.mouse.down();await page.mouse.move(box.x+245,box.y+135,{steps:4});await page.mouse.up();
    assert.notEqual(await digest(),base);
    await page.locator('#home').click();
    assert.equal(await digest(),base);
    await click('follow');
    await switcher.click();
    assert.equal(await switcher.getAttribute('aria-checked'),'false');
    const moving=await digest();
    await page.waitForTimeout(180);
    assert.notEqual(await digest(),moving);
    await switcher.click();
    const frozen=await digest();
    await page.waitForTimeout(180);
    assert.equal(await digest(),frozen);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.waitForFunction(()=>document.querySelector('#motion').getAttribute('aria-checked')==='false');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>document.querySelector('#motion').getAttribute('aria-checked')==='true');
    await click('point');
    const widths=[1370,1024,840,800,546,390,320];
    for(const width of widths) {
      await page.setViewportSize({width,height:width>=800?840:720});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        [...document.querySelectorAll('button')].every(b=>{
          const r=b.getBoundingClientRect();
          return r.width>=24 && r.height>=24 && r.left>=0 && r.right<=innerWidth+.1;
        }));
      assert.ok(fits,'overflow at '+width);
      await checkFrame();
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[]);
    console.log(webgl?'WebGL2':'Canvas 2D z-buffer','passed. 4 gestures, 3 states, 3 palettes, 3 views, drag, keyboard, motion,',
      widths.length,'widths,',requests.length,'requests.');
  } finally {await browser.close()}
}

(async()=>{await exercise(true);await exercise(false)})().catch(e=>{console.error(e);process.exitCode=1});
