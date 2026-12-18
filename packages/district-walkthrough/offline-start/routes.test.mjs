import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const source=name=>fileURLToPath(new URL(name,import.meta.url));
const run=(cwd,...args)=>spawnSync(process.execPath,[source('build.mjs'),...args],{cwd,encoding:'utf8'});
const directory=t=>{
  const cwd=mkdtempSync(join(tmpdir(),'Offline routes '));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  return cwd;
};
const targets=[
  ['First-Shift.html','../../first-shift/build.mjs','--stdout'],
  ['First-Shift-Queue.html','../../first-shift/queue/build.mjs','--stdout'],
  ['Twin-Shift.html','../../twin-shift/build.mjs'],
  ['Lantern-Hill.html','../lantern-hill/build.mjs']
];
function checkCard(file,links) {
  const html=readFileSync(file,'utf8');
  const css=html.split('<style>')[1].split('</style>')[0];
  const digest=createHash('sha256').update(css).digest('base64');
  assert.ok(html.includes("style-src 'sha256-"+digest+"'"));
  assert.match(html,/script-src 'none'/);
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/https?:|<script|<iframe|<form|<base|\ssrc=|\sonclick=|unsafe-inline/i);
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),links);
  return html;
}
test('Single offline folder, explicit routes, unchanged offline editions and no overwrite',t=>{
  const cwd=directory(t);
  assert.equal(run(cwd,'--public-check').status,1);
  assert.equal(run(cwd,'--release').status,1);
  assert.deepEqual(readdirSync(cwd),[]);
  const result=run(cwd);
  assert.equal(result.status,0,result.stderr);
  const folder=join(cwd,'Phantom-World-Offline');
  const trips=join(folder,'Trips');
  assert.deepEqual(readdirSync(folder).sort(),['START.html','Trips']);
  assert.deepEqual(readdirSync(trips).sort(),['LICENSE.txt','Local-Co-op.html',...targets.map(t=>t[0])].sort());
  for(const [name,file,...args] of targets) {
    const expected=execFileSync(process.execPath,[source(file),...args]);
    assert.deepEqual(readFileSync(join(trips,name)),expected,name);
  }
  const entry=join(folder,'START.html');
  const html=checkCard(entry,['Trips/First-Shift.html','Trips/First-Shift-Queue.html',
    'Trips/Local-Co-op.html','Trips/Lantern-Hill.html']);
  assert.match(html,/Historical public evidence/);
  assert.match(html,/Offline replay/);
  assert.match(html,/Fictional game/);
  const desks=checkCard(join(trips,'Local-Co-op.html'),['Twin-Shift.html','../START.html']);
  assert.match(desks,/Play both desks/);
  assert.match(desks,/Your choices and points stay in this game/);
  assert.match(desks,/<summary>After the first stop, what did we change/);
  assert.match(desks,/job was queued/);
  assert.match(desks,/cannot start a job, approve a merge or reveal current activity/);
  assert.match(desks,/npm --prefix packages\/twin-shift start/);
  assert.match(desks,/npm --prefix packages\/twin-shift run ferry/);
  assert.match(run(cwd).stderr,/EEXIST/);
  assert.equal(readFileSync(entry,'utf8'),html);

  const copy=join(cwd,'review','Phantom-World-Offline');
  cpSync(folder,copy,{recursive:true});
  writeFileSync(join(copy,'Trips','Lantern-Hill.html'),'stale copy');
  const mismatch=spawnSync(process.execPath,[source('browser.cjs'),'--extracted'],{cwd,encoding:'utf8'});
  assert.equal(mismatch.status,1);
  assert.match(mismatch.stderr,/Extracted file differs from build: Trips\/Lantern-Hill\.html/);
});

test('Browser proof accepts only named flags and refuses folder arguments before loading the archive',t=>{
  const cwd=directory(t);
  for(const args of [['sample-folder'],['--extracted','another-folder'],['--proof','--proof']]) {
    const result=spawnSync(process.execPath,[source('browser.cjs'),...args],{cwd,encoding:'utf8'});
    assert.equal(result.status,1);
    assert.match(result.stderr,/Folder arguments are not accepted/);
  }
  assert.deepEqual(readdirSync(cwd),[]);
});
