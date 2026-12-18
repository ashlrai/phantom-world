import test from 'node:test';
import assert from 'node:assert/strict';
import adapter from './adapter.js';
import f from './fixtures.js';

const t = f.start;
const base = { kind: 'exercise', source: 7, project: 9, mission: 4, provider: 1, pool: 1 };
const frame = (scenario = 'ready', rev = 41, at = t) => f.snapshot(scenario, rev, at);
function setup(input = frame(), options = base) {
  const receipt = adapter.create(options);
  const link = receipt.connect();
  const send = (data, now = t) => link.receive(JSON.stringify(data), now);
  assert.equal(send(input), 'accepted');
  const read = (now = t) => receipt.read(now);
  const approve = (now = t, patch = {}) => receipt.offer({ ...f.request(read(now).card, now), ...patch }, now);
  return { receipt, link, send, read, approve };
}

for (const [percent, cap, reserved] of [[0, 0, 125], [1, 1, 124], [25, 31, 94], [50, 62, 63], [100, 125, 0]]) {
  test(percent + '% caps the measured remainder and rounds down in this pool only', () => {
    const {receipt, read, approve} = setup();
    receipt.setPercent(percent);
    assert.equal(read().card.cap, cap);
    assert.equal(read().card.reserved, reserved);
    assert.equal(read().publicOffer, null);
    assert.equal(approve(), cap > 0);
    assert.equal(read().publicOffer?.cap ?? null, cap || null);
  });
}

test('private-only scope cannot opt into any mission and the default proposal is zero', () => {
  const {receipt, read, approve} = setup(frame(), { ...base, mission: null });
  assert.equal(read().card.percent, 0);
  receipt.setPercent(100);
  assert.equal(approve(), false);
  assert.equal(approve(t, { mission: 4 }), false);
  assert.equal(read().publicOffer, null);
});

test('every whole percentage is conservative, including small and zero allowances', () => {
  for (const remaining of [0, 1, 7, 125, 1000000000]) {
    const data = frame();
    data.window.remaining = remaining;
    const {receipt, read, approve} = setup(data);
    for (let i = 0; i <= 100; i++) {
      receipt.setPercent(i);
      const {cap, reserved} = read().card;
      assert.equal(cap, Math.floor(i * remaining / 100));
      assert.equal(cap + reserved, remaining);
      assert.equal(approve(), cap > 0);
    }
  }
});

for (const scenario of ['missing','withheld','stale','no-allowance','no-reset','ineligible','expired-reading']) {
  test(scenario + ' never yields a quantified amount', () => {
    const {receipt, read, approve} = setup(frame(scenario));
    receipt.setPercent(100);
    assert.equal(read().card.cap, null);
    assert.equal(read().card.reserved, null);
    assert.equal(approve(), false);
    assert.equal(read().publicOffer, null);
  });
}

test('known zero and an unavailable machine differ from a missing observation', () => {
  for (const scenario of ['full', 'blocked', 'paused']) {
    const {receipt, read, approve} = setup(frame(scenario));
    receipt.setPercent(100);
    assert.deepEqual(read().card.advertised, ['build','test']);
    assert.equal(read().card.status, 'unavailable');
    assert.equal(read().card.cap, 0);
    assert.equal(read().card.reserved, 125);
    assert.equal(approve(), false);
  }
  assert.equal(setup(frame('full')).read().card.free, 0);
  assert.equal(setup(frame('missing')).read().card.free, null);
});

test('public payload has an exact allowlist, no private project, source, percentage or owner balance', () => {
  const {receipt, read, approve} = setup();
  receipt.setPercent(25);
  assert.equal(approve(), true);
  assert.deepEqual(read().publicOffer, {
    schema: 'phantom-world.local-offer.v1', kind: 'exercise', mission: 4, sequence: 1,
    provider: 1, pool: 1, scope: 'owner-local', windowStart: t-4*86400000,
    resetAt: t+3*86400000, cap: 31, expiresAt: t+15000, authority:'none',
  });
  assert.ok(Object.isFrozen(read().publicOffer));
  assert.ok(Object.isFrozen(read().card.advertised));
});

test('optional disclosure includes only the selected capability and approved slot count', () => {
  for (const showSlots of [true,false]) for (const showCapability of [true,false]) {
    const {receipt,read,approve} = setup();
    receipt.setPercent(50);
    assert.equal(approve(t,{ showSlots, showCapability }),true);
    const out = read().publicOffer;
    assert.equal(out.advertised, showCapability ? 'build' : undefined);
    assert.equal(out.offeredSlots, showSlots ? 1 : undefined);
  }
});

test('approval is exact, bounded and bound to one source revision, pool, destination and proposal', () => {
  for (const patch of [
    {ownerApproved:false}, {source:2}, {kind:'observation'}, {windowStart:t}, {resetAt:t}, {cap:99}, {provider:2}, {pool:2}, {project:5}, {mission:8}, {revision:40},
    {percent:50}, {version:999}, {limit:4}, {limit:0}, {capability:'review'},
    {expiresAt:t}, {expiresAt:t+30001}, {showSlots:1}, {extra:true},
  ]) {
    const {receipt, read, approve} = setup();
    receipt.setPercent(25);
    assert.equal(approve(t,patch),false);
    assert.equal(read().publicOffer,null);
  }
});

test('a changed cap or pause immediately retracts the export and invalidates prior approvals', () => {
  const { receipt, read, approve } = setup();
  receipt.setPercent(25);
  const old = f.request(read().card,t);
  assert.ok(receipt.offer(old,t));
  receipt.setPercent(50);
  assert.equal(read().publicOffer,null);
  assert.ok(approve());
  assert.equal(read().publicOffer.cap,62);
  receipt.pause();
  assert.equal(read().publicOffer,null);
  assert.equal(read().card.free,3);
  receipt.setPercent(25);
  assert.equal(receipt.offer(old,t),false);
  assert.ok(approve());
  receipt.setPercent(0);
  assert.equal(read().publicOffer,null);
  assert.equal(read().card.reserved,125);
});

test('revoke invalidates old handles, requires a newer frame and never renews', () => {
  const {receipt, send, read, approve} = setup();
  receipt.setPercent(25);
  assert.ok(approve());
  receipt.withdraw();
  assert.equal(read().publicOffer,null);
  assert.equal(read().card.free,null);
  assert.equal(send(frame('ready',50)),'superseded');
  const next = receipt.connect();
  assert.equal(next.receive(JSON.stringify(frame()),t),'retired');
  assert.equal(next.receive(JSON.stringify(frame('ready',42)),t),'accepted');
  assert.equal(read().card.percent,0);
  assert.equal(read().publicOffer,null);
});

test('out-of-order revisions, foreign frames, replay and a newer revision cannot renew a grant', () => {
  const {receipt, read, send, approve} = setup();
  receipt.setPercent(25);
  assert.ok(approve());
  const out = read().publicOffer;
  assert.equal(send(frame('ready',40)),'older');
  assert.equal(send(frame()),'duplicate');
  for (const attr of ['pool','provider']) {
    const other = frame('ready',47);
    other.window[attr]++;
    assert.equal(send(other),'foreign');
  }
  assert.equal(send({...frame(),kind:'observation'}),'foreign');
  assert.equal(send({...frame(),source:3}),'foreign');
  assert.deepEqual(read().publicOffer,out);
  assert.equal(send(frame('ready',42)),'accepted');
  assert.equal(read().publicOffer,null);
  assert.equal(read().card.percent,0);
});

test('same revision changing only allowance or local free count fails closed', () => {
  for (const key of ['window','local']) {
    const {receipt, read, send, approve} = setup();
    receipt.setPercent(25);
    assert.ok(approve());
    const conflict = frame();
    if (key === 'window') conflict.window.remaining = 10;
    else conflict.local.free = 1;
    assert.equal(send(conflict),'conflict');
    assert.equal(read().publicOffer,null);
    assert.equal(send(frame()),'retired');
  }
});

test('offer, local measurement, heartbeat and provider evidence expire at the earliest boundary', () => {
  for (const field of ['offer','local','heartbeat','window']) {
    const data = frame();
    if (field === 'local') data.local.validUntil = t+5000;
    if (field === 'heartbeat') data.node.heartbeatAt = t-55000;
    if (field === 'window') data.window.measuredAt = t-55000;
    const {receipt, read, approve} = setup(data);
    receipt.setPercent(100);
    assert.ok(approve());
    const until = t+(field === 'offer' ? 15000 : 5000);
    assert.equal(read(until-1).publicOffer.expiresAt,until);
    assert.equal(read(until).publicOffer,null);
    assert.equal(read(until-1).publicOffer,null);
  }
});

test('a weekly rollover needs new evidence, a new percentage and a new owner decision', () => {
  const { receipt, read, send, approve } = setup(frame('reset-soon'));
  receipt.setPercent(100);
  const old = f.request(read().card,t);
  assert.ok(receipt.offer(old,t));
  assert.equal(read(t+9999).publicOffer.expiresAt,t+10000);
  assert.equal(read(t+10000).publicOffer,null);
  assert.equal(read(t+10000).card.windowState,'reset');
  assert.equal(read(t+10000).card.cap,null);
  const next = frame('ready',42,t+13000);
  next.window.startsAt = t+10000;
  next.window.resetAt = t+10000+604800000;
  assert.equal(send(next,t+13000),'accepted');
  assert.equal(read(t+13000).card.percent,0);
  assert.equal(receipt.offer(old,t+13000),false);
  assert.equal(read(t+13000).publicOffer,null);
});

test('two distinct weekly windows are never summed or interchangeable', () => {
  const a = setup(), b = setup(f.snapshot('ready',41,t,2,2), {...base, provider:2, pool:2});
  a.receipt.setPercent(25);
  b.receipt.setPercent(100);
  assert.ok(a.approve() && b.approve());
  assert.equal(a.read().publicOffer.cap,31);
  assert.equal(b.read().publicOffer.cap,80);
  assert.notEqual(a.read().publicOffer.resetAt,b.read().publicOffer.resetAt);
  a.receipt.withdraw();
  assert.equal(b.read().publicOffer.cap,80);
});

test('invalid snapshots are withheld without returning rejected values', () => {
  for (const mutation of [
    x=>x.share=false, x=>x.readiness.node.hostname='unwanted', x=>x.readiness.pools=[],
    x=>x.window.remaining=-1, x=>x.window.measuredAt=t+1, x=>x.window.account='unwanted',
    x=>x.local.origin='provider', x=>x.local.free=65, x=>x.node.caps=['unwanted'], x=>x.node.heartbeatAt=t+1,
  ]) {
    const {receipt,read,send,approve} = setup();
    receipt.setPercent(100);
    assert.ok(approve());
    const bad=frame('ready',42);
    mutation(bad);
    assert.equal(send(bad),'invalid');
    assert.equal(read().publicOffer,null);
    assert.ok(!JSON.stringify(read()).includes('unwanted'));
  }
});

test('window must include the measurement and the current clock, and be explicitly eligible', () => {
  for (const patch of [
    {startsAt: null}, {startsAt: t - 1000}, {startsAt: t + 1}, {resetAt: t},
    {measuredAt: null}, {eligible: null},
  ]) {
    const data = frame();
    Object.assign(data.window, patch);
    const {receipt, read, approve} = setup(data);
    receipt.setPercent(100);
    assert.equal(read().card.remaining, null);
    assert.equal(read().card.cap, null);
    assert.equal(approve(), false);
  }
});

test('an invalid allocation cannot keep a prior offer visible', () => {
  for (const value of [-1, 101, 5.5, null, '50']) {
    const {receipt, read, approve} = setup();
    receipt.setPercent(50);
    assert.ok(approve());
    assert.throws(() => receipt.setPercent(value));
    assert.equal(read().card.percent, 0);
    assert.equal(read().publicOffer, null);
  }
});

test('reconnecting while active discards the grant and rejects delayed callbacks', () => {
  const {receipt, link, send, read, approve} = setup();
  receipt.setPercent(50);
  assert.ok(approve());
  const current = receipt.connect();
  assert.equal(read().publicOffer, null);
  assert.equal(send(frame('ready', 44)), 'superseded');
  assert.equal(link.close(), 'superseded');
  assert.equal(current.receive(JSON.stringify(frame('ready', 42)), t), 'accepted');
  assert.equal(read().card.percent, 0);
  assert.equal(read().publicOffer, null);
});
