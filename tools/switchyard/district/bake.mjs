// Optional offline regeneration from the existing Switchyard meshes and shaders.
import {chromium} from 'playwright-core';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
await mkdir('plates',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage({offline:true,serviceWorkers:'block'});
 await p.route('**/*',async r=>{
   const {pathname,origin}=new URL(r.request().url());
   if(origin!=='http://127.0.0.1')return r.abort();
   if(pathname==='/')return r.fulfill({contentType:'text/html',body:'<canvas></canvas>'});
   if(!/^\/(art\/[a-z]+|map|foundry)\.js$/.test(pathname))return r.abort();
   let body=await readFile(pathname==='/foundry.js'?'foundry.js':'../../../public'+pathname,'utf8');
   if(pathname==='/art/math.js'){
     body=body.replace(/  const eye = lobby.*\n  const aim = lobby.*/, `  const eye=[[5.8,6.0,13.3],[2.9,2.55,7.6],[-4.9,2.28,4.22]][zoom];
  const aim=[[0,1.45,0],[0,2,0],[-7.35,1.09,2.48]][zoom];`)
       .replace(/  const cx = width[\s\S]*?  return \{\n    eye,/, '  const cx=width*.5,cy=height*.48,focal=width*[.84,.93,.67][zoom];\n  return {\n    eye,');
   }
   return r.fulfill({contentType:'application/javascript',body});
 });
 await p.goto('http://127.0.0.1/');
 const api=await p.evaluateHandle(async()=>(await import('/foundry.js')).set(document.querySelector('canvas')));
 for(let angle=Number(process.argv[2]||0);angle<3;angle++)for(let phase=0;phase<4;phase++){
   const pair=await api.evaluate((draw,[s,a])=>draw(s,a),[phase,angle]);
   for(const [i,data] of pair.entries()){
   if(!data.startsWith('data:image/webp;'))throw Error('WebP encoder unavailable');
   await writeFile('plates/'+angle+'-'+phase+(i?'-small':'')+'.webp',Buffer.from(data.split(',')[1],'base64'));
   }
 }
}finally{await browser.close()}
