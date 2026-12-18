import { test } from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { voyage } from '../ferry/game.mjs';
import { cargo, flags, landing, lanes } from '../ferry/cargo.mjs';
import { documentForFerry } from '../ferry/play.mjs';

function crew(start = true) {
  let time = 0;
  const send = voyage(() => time);
  const desks = [0, 1].map((seat) => {
    const act = (type) => send(seat, { type });
    const read = () => act('view');
    const play = (choice, id = read().id) => send(seat, { type: 'play', choice, id });
    act('hello');
    if (start) act('take');
    return { act, read, play };
  });
  const [rook, dawn] = desks;
  const skip = (ms) => {
    time += ms;
  };
  function advance(ms) {
    while (ms > 0) {
      const step = Math.min(3000, ms);
      skip(step);
      desks.forEach((d) => d.read());
      ms -= step;
    }
  }
  function delivery({ rush = false, before = 0, err = null } = {}) {
    const { run, port, serial } = rook.read();
    const [reader, pilot] = run % 2 ? desks : [dawn, rook];
    const box = cargo(run, port, serial - 1);
    pilot.play(box.channel + (rush ? 3 : 0));
    reader.play(box.match);
    if (err === 'inspect') reader.play((box.flag + 1) % 4);
    reader.play(box.flag);
    if (err === 'route') pilot.play((landing[box.flag] + 1) % 3);
    advance(before);
    return pilot.play(landing[box.flag]);
  }
  return { rook, dawn, send, skip, advance, delivery };
}

test('both fixture confirmations and the correct seat are required', () => {
  const { rook, dawn, send, advance } = crew(false);
  assert.throws(() => send(null, { type: 'hello' }), /Unknown desk/);
  assert.equal(rook.act('take').active, false);
  assert.equal(dawn.read().chart, null);
  advance(110000);
  assert.equal(dawn.play(0).seconds, 500);
  assert.equal(rook.read().bags, null);
  const s = dawn.act('take');
  assert.equal(s.authority, 'none');
  assert.equal(s.authentication, 'unverified');
  assert.equal(s.source, 'synthetic rehearsal');
  assert.equal(s.bags, null);
  assert.equal(s.active, true);
  assert.equal(rook.read().chart, null);
  assert.equal(rook.play(0).id, 0);
  for (const extra of [{ at: 1 }, { seat: 0 }, { score: 100 }, { role: 'Route' }, { authority: 'any' }]) {
    assert.equal(send(1, { type: 'play', choice: 0, id: 0, ...extra }).id, 0);
  }
  for (const choice of [-1, 6, 0.1, '0', NaN]) assert.equal(dawn.play(choice).id, 0);
  assert.equal(dawn.play(0).phase, 'bag');
  assert.equal(dawn.play(2).phase, 'bag');
  assert.equal(rook.play(2).record, 'Queued · no start');
  assert.equal(dawn.read().record, null);
  assert.equal(rook.play(0).phase, 'land');
  assert.equal(rook.play(0).phase, 'land');
  assert.equal(dawn.play(0).summary.mail, 1);
});

test('the chart and the seal have unique answers across 5,000 varied bags', () => {
  const records = new Set();
  for (let run = 1; run <= 10; run++) {
    for (let island = 0; island < 5; island++) {
      for (let serial = 0; serial < 100; serial++) {
        const b = cargo(run, island, serial);
        const safe = b.chart.filter((c) => !c.closed && c.depth >= b.draft).sort((a, b) => a.depth - b.depth);
        assert.ok(safe.length && safe[0].depth < safe[1].depth);
        assert.equal(safe[0].lane, lanes[b.channel]);
        const matches = b.bags.filter(
          (m) => m.lane === safe[0].lane && m.rev === b.rev && m.attempt === b.attempt,
        );
        assert.deepEqual(matches, [b.bags[b.match]]);
        assert.equal(matches[0].record, b.record);
        records.add(b.record);
        if (b.record.includes('61s') || b.record.includes('wrong revision'))
          assert.equal(flags[b.flag], 'Hold');
        if (b.record.includes('60s')) assert.equal(flags[b.flag], 'Fresh start');
        if (landing[b.flag] === 2) assert.match(b.record, /same revision|Matching merge/);
      }
    }
  }
  assert.equal(records.size, 12);
});

test('rush pays twice strictly before 16s, never on the boundary or after a correction', () => {
  for (const [options, expected] of [
    [{ rush: true, before: 15999 }, 2],
    [{ rush: true, before: 16000 }, 0],
    [{ rush: true, err: 'inspect' }, 0],
    [{ rush: true, err: 'route' }, 0],
    [{ err: 'inspect', before: 18000 }, 1],
    [{ err: 'route' }, 1],
  ]) {
    const s = crew().delivery(options);
    assert.equal(s.seals[0], expected);
    assert.equal(s.lastMail.sparks, expected);
    assert.equal(s.lastMail.errors, Number(Boolean(options.err)));
    assert.equal(s.summary.mail, 1);
    if (!expected) assert.equal(s.summary.score, 0);
  }
});

test('wrong seal, stale ID and retransmitted landing cannot fabricate a second delivery', () => {
  const { rook, dawn } = crew();
  const ticket = dawn.play(0).ticket;
  ticket.lane = 'other';
  assert.equal(rook.read().ticket.lane, 'Reed');
  assert.equal(rook.play(1).phase, 'bag');
  const stale = rook.read().id;
  assert.equal(rook.play(2).phase, 'flag');
  assert.equal(rook.play(0, stale).phase, 'flag');
  assert.equal(rook.play(0).phase, 'land');
  const id = dawn.read().id;
  const first = dawn.play(0, id);
  const retry = dawn.play(0, id);
  assert.equal(retry.repeats, 1);
  assert.equal(rook.read().repeats, 1);
  assert.deepEqual(first.log, retry.log);
  assert.equal(first.id, retry.id);
  assert.deepEqual(dawn.play(2, id).summary, first.summary);
  assert.equal(first.summary.score, 50);
});

test('lost contact caps active time, preserves both signals and holds while paused', () => {
  const { rook, dawn, skip, advance } = crew();
  dawn.play(3);
  rook.play(2);
  const pending = rook.play(0);
  advance(3000);
  // One desk keeps polling, its partner disappears.
  skip(2000);
  rook.read();
  skip(3000);
  const held = rook.read();
  assert.deepEqual(held.links, [true, false]);
  assert.equal(held.seconds, 493);
  assert.equal(held.rush, 9);
  assert.equal(dawn.play(0).phase, 'land');
  advance(20000);
  const resumed = dawn.act('hello');
  assert.deepEqual(resumed.pennant, pending.pennant);
  assert.deepEqual(resumed.ticket, pending.ticket);
  assert.equal(resumed.returns, 1);
  assert.equal(resumed.rush, 9);
  rook.act('pause');
  advance(300000);
  assert.equal(dawn.read().rush, 9);
  rook.act('resume');
  assert.equal(dawn.play(0).lastMail.sparks, 2);
});

test('a pending, unlanded bag expires exactly at the tide and cannot land on a later island', () => {
  const { rook, dawn, advance } = crew();
  advance(99000);
  dawn.play(0);
  rook.play(2);
  const { id } = rook.play(0);
  advance(1000);
  const next = dawn.play(0, id);
  assert.equal(next.port, 1);
  assert.equal(next.remaining, 100);
  assert.equal(next.phase, 'chart');
  assert.equal(next.ticket, null);
  assert.equal(next.pennant, null);
  assert.equal(next.summary.mail, 0);
  assert.equal(next.active, true);
});

test('five full tides, distinct desk outcomes, exact four-light win and shared replay', () => {
  // Same decisions in all three runs except one independently changed rush call.
  for (const mistake of [null, 'route', 'inspect']) {
    const { rook, dawn, delivery, advance } = crew();
    for (let i = 0; i < 4; i++) {
      delivery({ rush: true, err: i === 3 ? mistake : null });
      delivery();
      advance(100000);
    }
    advance(99999);
    assert.equal(rook.read().seconds, 1);
    advance(1);
    const end = rook.read();
    assert.equal(end.phase, 'end');
    assert.equal(end.summary.won, !mistake);
    assert.equal(end.summary.lit, mistake ? 3 : 4);
    assert.equal(end.log.length, 6);
    assert.deepEqual(end.summary, dawn.read().summary);
    assert.equal(rook.play(0).run, 1);
    assert.deepEqual(rook.play(0).votes, [0]);
    assert.equal(dawn.play(0, end.id).run, 2);
    assert.equal(rook.read().role, 'Route');
    assert.equal(dawn.read().role, 'Inspect');
    assert.deepEqual(dawn.read().previous, end.summary);
    assert.equal(rook.play(0, end.id).phase, 'chart');
    assert.equal(delivery().summary.mail, 1);
  }
});

test('only bounded local page resources are present', () => {
  const html = documentForFerry();
  for (const tag of ['style', 'script']) {
    const body = html.split('<' + tag + '>')[1].split('</' + tag + '>')[0];
    assert.ok(
      html.includes(tag + "-src 'sha256-" + createHash('sha256').update(body).digest('base64') + "'"),
    );
  }
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(
    html,
    /localStorage|sessionStorage|WebSocket|fetch\(|innerHTML|location\.href|https:\/\//,
  );
  assert.match(html, /prefers-reduced-motion/);
});
