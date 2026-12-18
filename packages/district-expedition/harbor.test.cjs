'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {readFileSync,writeFileSync,mkdtempSync,rmSync} = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {createHash} = require('node:crypto');
const fixture = require('./district.js');
const {sites,routes,bridges,initial,step,count,next,lit,finished,source,replay} = require('./engine.js');
const read = name => readFileSync(join(__dirname,name),'utf8').replaceAll('\r\n','\n');
const hash = (text,format='hex') => createHash('sha256').update(text).digest(format);
const build = root => execFileSync(process.execPath,[join(root,'build.mjs')],{encoding:'utf8'});

test('One district has ten distinct, pinned public project snapshots',()=>{
  assert.equal(fixture.version,'phantom-harbor/1');
  assert.equal(fixture.map,'Phantom World');
  assert.equal(fixture.district,'Phantom');
  const slugs=['phantom','phantom-secrets','locus','lexicon','ashlr-plugin','ashlr-md',
    'ashlr-stack','binshield','webfetch','ashlr-core-efficiency'];
  assert.deepEqual(sites.map(site=>site.slug),slugs);
  for (const field of ['name','head','place','role','blob','color']) {
    assert.equal(new Set(sites.map(site=>site[field])).size,10);
  }
  sites.forEach((site,id)=>{
    assert.match(site.head,/^[a-f0-9]{40}$/);
    assert.match(site.blob,/^[a-f0-9]{40}$/);
    const repository='https://github.com/ashlrai/'+slugs[id];
    assert.deepEqual(source(id),{repository,pinned:repository+'/blob/'+site.head+'/README.md'});
    assert.equal(new Set(site.tasks).size,2);
    assert.ok([0,1].includes(site.answer));
    assert.ok(Object.isFrozen(site.tasks));
  });
  assert.throws(()=>source(10),RangeError);
});

test('Replay is byte-equivalent to the pinned public tape, separate from the README',()=>{
  assert.equal(hash(JSON.stringify(replay,null,2)+'\n'),'7eef3bc57f67a5569815bfc42ee0fedbda7c339e6ecfb7d1ae5e6c4c137ec919');
  assert.equal(replay.check.head_sha,replay.head);
  assert.equal(replay.publication.head,replay.head);
  assert.notEqual(sites[0].head,replay.head);
  assert.match(read('index.html'),/phantom-world\/blob\/2be8b31161a9352c9b2b1ca6bdc07cfd8a669279\/fixtures\/phantom-14518\.json/);
});

test('The geometric map and the accessible order agree on all thirteen bridges',()=>{
  assert.equal(bridges.length,13);
  for(const lines of [fixture.rows,fixture.columns]) {
    assert.deepEqual(lines.flat().sort((a,b)=>a-b),sites.map((_,i)=>i));
  }
  fixture.rows.forEach((row,r)=>row.forEach((id,c)=>{
    assert.equal(sites[id].x,(row.length===4 ? 150 : 300)+300*c);
    assert.equal(sites[id].y,163+r*261);
  }));
  const inverse={east:'west',west:'east',north:'south',south:'north'};
  for(const [id,record] of routes.entries()) {
    for(const [direction,target] of Object.entries(record)) {
      assert.equal(routes[target][inverse[direction]],id);
      assert.equal(step(step(initial(),'travel',id),'walk',direction).at,target);
    }
  }
});

test('A deterministic walking tour can finish at home without jumping',()=>{
  let s=initial();
  const tour=['north','east','east','south','west','south','west','west','north','east'];
  const seen=[];
  for(const direction of tour) {
    seen.push(s.at);
    s=step(s,'answer',sites[s.at].answer);
    assert.equal(finished(s),false);
    s=step(s,'walk',direction);
  }
  assert.deepEqual(seen,[0,1,2,3,6,5,9,8,7,4]);
  assert.equal(finished(s),true);
  assert.equal(count(s),10);
});

test('Travel, retries, unknown input and duplicate answers never grant extra lights',()=>{
  for (const [id,site] of sites.entries()) {
    const s=step(initial(),'travel',id);
    const retry=step(s,'answer',1-site.answer);
    assert.equal(retry.retry,true);
    assert.equal(count(retry),0);
    const correct=step(retry,'answer',site.answer);
    assert.ok(lit(correct,id));
    assert.equal(step(correct,'answer',site.answer),correct);
    assert.equal(count(correct),1);
  }
  const s=initial();
  for(const action of ['travel','walk','answer','complete','lights']) {
    for(const bad of [null,{},[],NaN,0.5,-1,10,'1','constructor','__proto__']) {
      assert.equal(step(s,action,bad),s);
    }
  }
  const corner=step(s,'travel',1);
  assert.equal(step(corner,'walk','north'),corner);
});

test('Suggested travel visits each unlit station once and closes the loop',()=>{
  function tour() {
    let s=initial();
    const order=[];
    for(let i=0;i<sites.length;i++) {
      assert.ok(!lit(s,s.at));
      order.push(s.at);
      s=step(s,'answer',sites[s.at].answer);
      s=step(s,'travel',next(s));
    }
    assert.ok(finished(s));
    return order;
  }
  assert.deepEqual(tour(),tour());
});

test('Standalone is reproducible with CRLF, exact CSP hashes and no external script or style',t=>{
  const tmp=mkdtempSync(join(tmpdir(),'harbor '));
  t.after(()=>rmSync(tmp,{recursive:true,force:true}));
  for(const file of ['index.html','district.js','engine.js','art.js','play.js','harbor.css','build.mjs','LICENSE']) {
    writeFileSync(join(tmp,file),read(file).replaceAll('\n','\r\n'));
  }
  const html=build(__dirname);
  assert.equal(html,build(tmp));
  assert.ok(html.includes(read('LICENSE')));
  assert.doesNotMatch(html,/unsafe-inline|unsafe-eval|<script\s|<link rel="stylesheet"|src="https?:/i);
  for (const kind of ['script','style']) {
    const block=html.split('<'+kind+'>');
    assert.equal(block.length,2);
    const text=block[1].split('</'+kind+'>')[0];
    assert.ok(html.includes(kind+"-src 'sha256-"+hash(text,'base64')+"';"));
  }
  assert.ok(html.includes("connect-src 'none'"));
});
