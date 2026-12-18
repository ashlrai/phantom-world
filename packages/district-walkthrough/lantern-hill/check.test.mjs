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
  for(const [path,expected] of Object.entries({
    'marks/phantom.svg':'1917d65cc411186522e1ccacea4a461b7b04707ce0ab444a33abbc1a1d880bba',
    'marks/world.svg':'90233aa370b1e1a8465e55e758c5397aeb5288f7f34cb7e1fc948e9bc58ceb91',
    'sample/LICENSE':'ea83fca433889cc0e0405d48e5170a61482329eb80f74c67e3a268390394b54a',
    'sample/baseline.txt':'3052d2a6f4912716ee7885b08f9f2a9000ca0b342662ce3ed585b8f7f4d6dfcb',
    'sample/checks.txt':'62f97116fbff2b761ed718250bd03fe99312d535a05ec80def8c27e9206ff691',
    'sample/package.txt':'7bd2b7b0479902ad121d19fb03cec83c064b0a0aad3aa63afb19f41b262c290d'
  })) assert.equal(hash(read(path)),expected,path);
});

test('A CRLF checkout writes the same file from any directory and refuses other destinations or overwrites',t=>{
  const root=mkdtempSync(join(tmpdir(),'lantern build '));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const dir=join(root,'lantern-hill');
  mkdirSync(join(dir,'marks'),{recursive:true});
  mkdirSync(join(dir,'sample'));
  const marks=['marks/phantom.svg','marks/world.svg'];
  for(const path of ['build.mjs','scene.mjs','page.html','style.css','route.cjs','trials.cjs',
                     'play.js','LICENSE','sample/LICENSE',...marks]) {
    writeFileSync(join(dir,path),read(path).replaceAll('\n','\r\n'));
  }
  const run=(...args)=>spawnSync(process.execPath,[join(dir,'build.mjs'),...args],{encoding:'utf8'});
  const target=join(root,'Lantern-Hill.html');
  assert.match(run('--write','elsewhere.html').stderr,/Expected no arguments/);
  const result=run('--write');
  assert.equal(result.status,0,result.stderr);
  assert.equal(readFileSync(target,'utf8'),build());
  writeFileSync(target,'preserve this file');
  assert.match(run('--write').stderr,/EEXIST/);
  assert.equal(readFileSync(target,'utf8'),'preserve this file');
  for(const mark of marks) {
    writeFileSync(join(dir,mark),read(mark)+' ');
    const rejected=run();
    assert.equal(rejected.status,1);
    assert.match(rejected.stderr,/Unexpected project mark/);
    assert.equal(rejected.stdout,'');
    writeFileSync(join(dir,mark),read(mark));
  }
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
import Trials from './trials.cjs';
const {change,run,proof,charts,rules,drills}=Trials;
function walk(actions,start=Trials.initial()) {
  return actions.reduce((state,action)=>Array.isArray(action)?change(state,...action):change(state,action),start);
}
const kit=['source','reprints','join','trim','test','carry'];
const collision=['seal',['pin',1],['pin',4],'trace'];
const plans=[
  ['load','quick'],['switch',2],['switch',5],'cross',
  ['load','quick'],['switch',0],['switch',2],'cross',
  ['load','quick'],['switch',5],'cross'
];
test('Equal workload, order and mismatch costs on every race',()=>{
  for(const key of Object.keys(charts)) {
    for(const mode of ['old',...rules]) {
      const result=run(key,mode);
      assert.deepEqual(result.rows.map(r=>[r.input,r.want]),charts[key].orders);
      assert.equal(result.cost,result.printing+4*(result.rows.length-result.passed));
      assert.equal(result.ok,result.rework===0 && (!charts[key].limit || result.cost<=charts[key].limit));
      assert.deepEqual(result,run(key,mode));
      assert.ok(Object.isFrozen(result.rows[0]));
    }
  }
  assert.equal(run('day','old').printing,12);
  assert.equal(run('day','old').rework,16);
  assert.deepEqual(charts.public.orders,Hill.examples);
  assert.throws(()=>run('day','manual',new Array(6)));
  assert.throws(()=>run('night','grant'));
  assert.throws(()=>run('other','wide'));
});
test('Speed is tempting on known signs, but the unseen piers collide',()=>{
  assert.equal(run('day','quick').cost,6);
  assert.equal(run('day','wide').cost,12);
  assert.ok(run('day','quick').ok);
  assert.ok(!run('night','quick').ok);
  assert.equal(run('night','quick').passed,4);
  assert.ok(run('night','wide').ok);
  assert.ok(Trials.collides([1,4]));
  assert.ok(!Trials.collides([1,1]));
  const all=new Set();
  for(const group of Object.values(charts)) for(const [title] of group.orders) {
    if(group===charts.night || group===charts.dawn) assert.ok(!all.has(title));
    all.add(title);
  }
  assert.equal(proof('raw').won,false);
  assert.equal(run('dawn','raw').cost,10);
  assert.equal(run('dawn','fit').cost,8);
  assert.deepEqual(rules.filter(mode=>proof(mode).won),['fit']);
});
test('All 192 drill layouts agree with quality and tide limits',()=>{
  const solutions=drills.map(key=>{
    let count=0;
    for(let i=0;i<64;i++){
      const plan=Array.from({length:6},(_,slot)=>i&(1<<slot)?'wide':'quick');
      const result=run(key,'manual',plan);
      assert.equal(result.ok,result.passed===6 && result.printing<=charts[key].limit);
      if(result.ok) count++;
    }
    return count;
  });
  assert.deepEqual(solutions,[1,5,1]);
});
test('Both nominations can recover. Invalid guesses, partial loads and an over-budget rule cannot finish',()=>{
  for(const pick of ['quick','wide']) {
    const day=walk([...kit,pick]);
    assert.equal(day.phase,'day');
    const missed=walk(['seal',['pin',4],['pin',3],'trace'],day);
    assert.equal(missed.phase,'night');
    const station=walk(collision,day);
    assert.equal(station.phase,'sort');
    assert.deepEqual(station.plan,Array(6).fill(pick));
    for(const action of ['cross','seal','inspect','return','approve','join','deploy','restart'])
      assert.equal(change(station,action),station);
    const prepared=walk(plans,station);
    assert.equal(prepared.phase,'rule');
    assert.equal(prepared.logs.length,3);
    const failure=walk([['choose','raw'],'inspect','return'],prepared);
    assert.equal(failure.phase,'audit');
    const replay=walk(['revise',['choose','fit']],failure);
    assert.equal(replay.attempts,2);
    assert.equal(replay.rule,'fit');
    assert.equal(change(replay,'return'),replay);
  }
});
test('Counterexample names must actually change the plate decision. No hidden live operation',()=>{
  const start=walk([...kit,'quick',...collision,...plans,['choose','fit'],'inspect']);
  assert.equal(start.phase,'craft');
  let valid=0;
  for(let i=0;i<27;i++) {
    const pieces=[i%3,Math.floor(i/3)%3,Math.floor(i/9)];
    const actions=pieces.flatMap((n,index)=>Array.from({length:n},()=>['piece',index]));
    const built=walk(actions,start);
    const sample=Trials.specimen(built.pieces);
    assert.equal(sample.different,sample.title.length>12 && sample.print.length<=12);
    const next=change(built,'stamp');
    if(!sample.different) {
      assert.equal(next,built);
      continue;
    }
    valid++;
    assert.equal(next.phase,'tower');
    const home=walk(['claim','return'],next);
    assert.equal(home.phase,'home');
    assert.equal(Trials.specimen(home.pieces).print,sample.print);
    assert.deepEqual(change(home,'restart'),Trials.initial());
  }
  assert.ok(valid>1 && valid<27);
  for(const value of [null,[],[4,0,0],['1',2,0],[0,1,0,0]]) assert.equal(Trials.specimen(value),null);
  assert.equal(proof('grant'),null);
  assert.equal(change(start,'return'),start);
  const totals=proof('fit').races.slice(1).reduce(([b,a],r)=>[b+r.before.cost,a+r.after.cost],[0,0]);
  assert.deepEqual(totals,[68,22]);
});
