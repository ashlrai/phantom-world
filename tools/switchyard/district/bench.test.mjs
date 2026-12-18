import { test } from 'node:test';
import assert from 'node:assert/strict';
import './bench.js';
import './district.js';
const phase = SwitchyardDistrict.phase;
const all = [true, true, true];
const display = ({ id, state, proof, index, builds }) => ({ id, state, proof, index, builds });
const validResult = LampBench.open(all)(12);
const proven = display(validResult);
test('one complete exact proof permits the lift', () => {
  assert.equal(proven.builds,6);
  assert.equal(phase(proven),3);
  for (const key of Object.keys(proven.proof)) {
    for (const value of [false, null, undefined, 1, 'yes']) {
      assert.equal(phase({...proven, proof:{...proven.proof,[key]:value}}),2);
    }
  }
  for (const id of ['', 'mismatch', null]) assert.equal(phase({...proven,id}),2);
  for (const state of [null,{},'proven',{state:'unknown'}]) assert.equal(phase(state),0);
  assert.equal(phase({state:'proven'}),2);
});
test('every omission drops a distinct guarantee, even with fewer builds', () => {
  for (let n=0;n<8;n++) {
    const fields = all.map((_,i)=>!!(n & (1<<i)));
    const run = LampBench.open(fields);
    const mid = run(6);
    assert.equal(phase(display(mid)),1);
    const result = run(12);
    assert.equal(phase(display(result)),n===7?3:2);
    assert.ok(result.builds < 12);
    assert.equal(result.ledger.length,12);
    assert.equal(mid.ledger.length,6);
    assert.deepEqual(result.ledger.map(p=>p.stock),validResult.ledger.map(p=>p.next));
    assert.equal(result.proof.budget,true);
    assert.deepEqual(result,LampBench.open(fields)(12));
  }
  for (const [i,key] of ['isolated','correct','accessible'].entries()) {
    const result=LampBench.open(all.map((_,j)=>i!==j))(12);
    assert.equal(result.proof[key],false);
    assert.equal(result.faults[key],[3,11,9][i]);
  }
});
test('stale and historical evidence cannot light the drive or inherit a proven pose', () => {
  for (const state of ['stale','historical','unknown','gap','expired','live']) {
    assert.equal(phase({...proven,state}),0);
  }
  for (const flag of [{stale:true},{source:'historical'},{current:false},{freshness:'unknown'},{status:'stale'}]) {
    for (const state of ['proven','running']) assert.equal(phase({...proven,state,...flag}),0);
    assert.equal(phase({...proven,proof:{...proven.proof,...flag}}),0);
  }
  assert.equal(phase({...proven,id:' ',proof:{...proven.proof,id:' '}}),2);
  assert.equal(phase({...proven,state:'rejected'}),2);
  assert.equal(phase({state:'running'}),1);
});

import { fromWorkshop } from './workshop.mjs';
import { foundryPanel } from './panel.mjs';
test('the active run, receipt and nested proof must agree, with no foreign fields', () => {
  const { id, state, proof } = proven;
  const receipt = { id, state, proof };
  assert.deepEqual(fromWorkshop(id, receipt), receipt);
  for (const other of [null, '', 'other']) {
    assert.notEqual(phase(fromWorkshop(other, receipt)),3);
    assert.notEqual(phase(fromWorkshop(id, {...receipt,id:other})),3);
    assert.notEqual(phase(fromWorkshop(id, {...receipt,proof:{...proof,id:other}})),3);
  }
  for (const key of Object.keys(proof)) {
    const incomplete = { ...proof };
    delete incomplete[key];
    assert.notEqual(phase(fromWorkshop(id, {...receipt,proof:incomplete})),3);
    assert.notEqual(phase(fromWorkshop(id, {...receipt,proof:{...proof,[key]:false}})),3);
  }
  for (const bad of [null,{},validResult,{...receipt,state:'running'}, {...receipt,state:'rejected'},
    {...receipt,state:'historical'}, {...receipt,state:'stale'}, {...receipt,current:false},
    {...receipt,source:'unknown'}, {...receipt,proof:{...proof,stale:true}}]) {
    assert.ok([0,2].includes(phase(fromWorkshop(id, bad))));
  }
});
test('the sibling panel contains only embedded art, scoped styles and the renderer',async()=>{
  const {markup,css,script}=await foundryPanel();
  assert.equal(markup.split('data:image/webp;base64,').length-1,24);
  assert.doesNotMatch(markup+css+script,/LampBench|id="desk"|Run comparison|https?:|localStorage|fetch\(/);
  assert.doesNotMatch(markup,/<script|<form|<iframe/);
});
