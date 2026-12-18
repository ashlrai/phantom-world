'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { brief, preview } = require('../proposal.js');

test('six synthetic owner questions stay bounded, unsent and separate from tickets', () => {
  const seen = new Set();
  for (const task of [0, 1, 2]) {
    for (const minutes of [5, 10]) {
      const value = preview(brief(task, minutes));
      assert.equal(value.repository, 'ashlrai/phantom-world');
      assert.deepEqual(value.scope, ['packages/factory-workshop/' + ['README.md', 'index.html', 'example.v1.json'][task]]);
      assert.deepEqual(value.limits, {
        maxMinutes: minutes, maxFiles: 1, maxHumanReviews: 1, providerCalls: 0, spend: 0, writes: 0,
      });
      assert.ok(value.goal && value.reviewOwner && value.acceptance && value.synthetic);
      assert.equal(value.execution, 'unconfirmed');
      assert.equal(value.submitted, false);
      assert.equal(value.receipt, null);
      const { question, options, askedBy } = value.ownerQuestion;
      assert.ok(question.length <= 160 && question.includes(value.id));
      assert.doesNotMatch(question, /[\r\n[\]()]/);
      assert.ok(!question.toLowerCase().includes('resolved'));
      assert.ok(options.every(option => /^[a-z][a-z0-9 '-]{0,23}$/.test(option)));
      assert.equal(new Set(options).size, 2);
      assert.equal(askedBy, 'Workshop');
      assert.equal(Object.hasOwn(value, 'dispatch'), false);
      seen.add(question);
    }
  }
  assert.equal(seen.size, 6);
});

test('typed review declines foreign fields, altered identity, raw text and scope escalation', () => {
  const valid = brief(0, 5);
  for (const input of [null, 'text', 1, [], {}, { ...valid, revision: 'other' },
    { ...valid, worker: 'other' }, { ...valid, leader: 'other' }, { ...valid, repo: 'sample/other' },
    { ...valid, scope: ['other'] }, { ...valid, minutes: 11 }, { ...valid, goal: 'other' },
    { ...valid, command: 'sample' }, { ...valid, token: 'sample' }, { ...valid, approved: true },
    { ...valid, [Symbol('unknown')]: false }, { ...valid, minutes: '5' }, Object.create(valid)]) {
    assert.throws(() => preview(input), TypeError);
  }
  const record = { ...valid };
  Object.defineProperty(record, 'worker', { get() { assert.fail('unexpected read'); } });
  assert.throws(() => preview(record), TypeError);
});
