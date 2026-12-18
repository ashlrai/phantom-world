import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import Hill from './route.cjs';

const read=p=>readFileSync(new URL(p,import.meta.url),'utf8').replaceAll('\r\n','\n');
const hash=(s,format='hex')=>createHash('sha256').update(s).digest(format);
const build=()=>execFileSync(process.execPath,[fileURLToPath(new URL('build.mjs',import.meta.url))],{encoding:'utf8'});

test('Official public files are unchanged, including original MIT notice and test digest',()=>{
  for(const [path,blob] of Object.entries({
    'marks/world.svg':'3b8b4cbd74b9dd2da598b3d67a69e564aea25bd1',
    'marks/phantom.svg':'c68cf235e4929390ec9a2e88c401724d6a52f911',
    'sample/LICENSE':'c7c1b8b8b454b2b8b5c3918eaa83f85d6c2dc909',
    'sample/checks.txt':'331c6200f7e6cbe27928189905d95baeacf26467',
    'sample/baseline.txt':'88a47a3482a5e66881107071cf4c2f340c23cc7a',
    'sample/package.txt':'a9da0fa373136ebc5ba37c93f16272d3a8147655'
  })) {
    const bytes=Buffer.from(read(path));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),blob);
  }
  assert.equal(hash(read('sample/checks.txt')),'62f97116fbff2b761ed718250bd03fe99312d535a05ec80def8c27e9206ff691');
});

test('Run the unchanged upstream Node tests against baseline and both actual press tools',t=>{
  const dir=mkdtempSync(join(tmpdir(),'lantern-sample-'));
  try {
    mkdirSync(join(dir,'src'));mkdirSync(join(dir,'test'));
    writeFileSync(join(dir,'package.json'),read('sample/package.txt'));
    writeFileSync(join(dir,'test/slugify.test.js'),read('sample/checks.txt'));
    // Keep the nested runner independent of the parent test context.
    const env={...process.env};
    delete env.NODE_TEST_CONTEXT;
    for(const [label,joinRuns,trim,passed] of [
      ['original',false,false,1],['joined',true,false,1],['trimmed',false,true,2],['both',true,true,3]
    ]) {
      const src=label==='original' ? read('sample/baseline.txt') :
        Hill.slug.toString()+'\nexport const slugify=title=>slug(title,'+joinRuns+','+trim+');\n';
      writeFileSync(join(dir,'src/slugify.js'),src);
      const result=spawnSync(process.execPath,['--test','--test-reporter=tap','test/slugify.test.js'],{cwd:dir,encoding:'utf8',env});
      assert.equal(result.status,passed===3?0:1,result.stderr);
      assert.ok(result.stdout.includes('# pass '+passed+'\n'),result.stdout);
      assert.ok(result.stdout.includes('# fail '+(3-passed)+'\n'));
      assert.equal(Hill.inspect({join:joinRuns,trim}).passed,passed);
      t.diagnostic(label+' passed '+passed+'/3');
    }
    assert.equal(readFileSync(join(dir,'test/slugify.test.js'),'utf8'),read('sample/checks.txt'));
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
test('Changes invalidate the check, no shortcuts or scope expansion, both repair orders work',()=>{
  const walk=(state,actions)=>actions.reduce(Hill.step,state);
  for(const tools of [['join','trim'],['trim','join']]){
    const first=Hill.initial();
    for(const attempt of ['test','carry','return','trim','rewrite','claim','approve','deploy','restart',null,2])
      assert.equal(Hill.step(first,attempt),first);
    const partial=walk(first,['source',tools[0],'test','carry']);
    assert.equal(partial.stage,1);
    assert.equal(partial.checked,false);
    const repaired=walk(partial,[tools[1],'carry']);
    assert.equal(repaired.stage,1);
    const checked=Hill.step(repaired,'test');
    assert.equal(checked.checked,true);
    const changed=walk(checked,['trim','trim','carry']);
    assert.equal(changed.stage,1);assert.equal(changed.checked,false);
    const tower=Hill.step(checked,'carry');
    assert.equal(tower.stage,2);
    assert.equal(Hill.step(tower,'claim'),tower);
    const home=walk(tower,['forge','carry','return']);
    assert.equal(home.stage,3);
    assert.equal(Hill.slug('Café',home.join,home.trim),'caf');
    assert.deepEqual(Hill.step(home,'restart'),first);
    assert.deepEqual(Object.keys(home),['stage','join','trim','checked']);
  }
});
test('Local-only reproducible standalone. Exact CSP and GitHub links, no provider, identity or storage',()=>{
  const html=build();
  assert.equal(html,build());
  assert.doesNotMatch(html,/unsafe-inline|unsafe-eval|<script\s|<iframe|<form|<object|<foreignObject|\bfetch\s*\(|WebSocket|sendBeacon|document\.cookie|localStorage|sessionStorage|discord\.|javascript:|\{\{/i);
  assert.match(html,/connect-src 'none'/);
  for(const kind of ['style','script']) {
    const text=html.split('<'+kind+'>')[1].split('</'+kind+'>')[0];
    assert.ok(html.includes(kind+"-src 'sha256-"+hash(text,'base64')+"';"));
  }
  for(const path of ['marks/world.svg','marks/phantom.svg']) assert.ok(html.includes(Buffer.from(read(path)).toString('base64')));
  const links=[...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map(m=>m[1]);
  const repo='https://github.com/ashlrai/phantom';
  const root=repo+'/blob/5c973981c0df08d6810dcd3c05c44021d3623cf9/';
  const example=root+'examples/first-verified-change/';
  assert.deepEqual(links,[repo,example+'README.md',root+'README.md',example+'src/slugify.js',
    example+'test/slugify.test.js',example+'scripts/check-evidence.mjs',
    root+'src/web-ui/public/logos/phantom-workbench-logo.svg',
    repo+'-world/blob/814c41c4a7fc022df31cc2c8fc55f42890698a3f/public/mark.svg',root+'CONTRIBUTING.md']);
});

test('Only a checked repair produces a report and every comparison uses the same input',()=>{
  const route=actions=>actions.reduce(Hill.step,Hill.initial());
  const walk=['source','join','trim','test','carry'];
  for(let count=0;count<walk.length;count++) assert.equal(Hill.receipt(route(walk.slice(0,count))),null);
  const report=Hill.receipt(route(walk));
  assert.equal(report.score,'1/3 → 3/3 passed');
  assert.deepEqual(report.cases,[
    {input:'Phantom',before:'phantom',after:'phantom'},
    {input:'Hello, World!',before:'hello--world-',after:'hello-world'},
    {input:'  Ship it  ',before:'--ship-it--',after:'ship-it'}
  ]);
  assert.deepEqual(Hill.receipt(route([...walk,'return'])),report);
  assert.equal(Hill.receipt(route([...walk,'return','restart'])),null);
  assert.equal(Hill.receipt(route([...walk,'forge','trim','carry'])),null);
});
