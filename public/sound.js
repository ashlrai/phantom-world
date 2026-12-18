// yard-mixer.js mirrors packages/switchyard-feedback/src/sound.mjs. The chapter
// serves only public/*.js modules. test/sound.test.js checks the two stay equal.
import { createMixer } from './yard-mixer.js';
import { stations } from './map.js';

// The archive has already matched the job to its tested head. Pin the selected
// receipt too. A changed tape must be reviewed before it can ring this bell.
function selectedJob(e) {
  return (
    e?.source === 'public-replay' &&
    e.repo === 'ashlrai/phantom' &&
    e.pr === 14518 &&
    e.head === '41d43461d7242b1d9e868a9ac1b7e9cb8786962d' &&
    e.run === 50177037388 &&
    e.attempt === 1 &&
    e.job === 154739757937 &&
    e.name === 'Fast gate'
  );
}

const integer = (n) => Number.isSafeInteger(n) && n >= 0;

// The saved game commits a choice only after the incoming handoff is
// accepted. Consent can disqualify a cue, never supply the check result.
function acceptedTurn(before, after) {
  const a = before.game;
  const b = after.game;
  if (before.epoch === undefined && before.roomId === undefined) {
    return !('handoff' in a) && !('handoff' in b);
  }
  if (!before.epoch || !before.roomId || before.mode !== 'duo') return false;
  if (a.step === 0) return a.handoff === null;
  const h = a.handoff;
  return !!h?.id && h.run === a.run && h.step === a.step && h.to === a.turn &&
    h.from === 1 - h.to && integer(h.acceptedAt) && integer(h.acceptedRevision) &&
    h.acceptedRevision > 0 && h.acceptedRevision <= before.revision;
}

// Only compare adjacent connected snapshots. No observer, messages, player
// identities, predictions, inspector cursor, room keys or commands enter audio.
export function chapterCue(before, after) {
  if (!Array.isArray(before?.events) || !Array.isArray(after?.events)) return null;
  const past = before.events.at(-1);
  const event = after.events.at(-1);
  const a = before.game;
  const b = after.game;
  if (
    !a || !b || !past || !event || before.protocol !== 1 || after.protocol !== 1 ||
    before.epoch !== after.epoch || before.roomId !== after.roomId ||
    before.seat !== after.seat || before.mode !== after.mode ||
    !integer(before.seq) || !integer(after.seq) || after.seq !== before.seq + 1 ||
    !integer(past.id) || !integer(event.id) || event.id !== past.id + 1 ||
    !integer(a.run) || !a.run || a.run !== b.run ||
    !integer(before.serverTime) || !integer(after.serverTime) ||
    !integer(event.at) || event.at < before.serverTime ||
    after.serverTime < event.at || after.serverTime - event.at > 1500
  ) return null;

  if (['signal', 'ping', 'arrival'].includes(event.type)) {
    return a.step === b.step && before.revision === after.revision
      ? { kind: 'movement', caption: 'Crew · rail tap' }
      : null;
  }

  const station = integer(a.step) && stations[a.step];
  if (
    !station || event.step !== a.step || event.station !== station.id ||
    ![0, 1].includes(a.turn) || event.seat !== a.turn ||
    !integer(before.revision) || !integer(after.revision) || after.revision !== before.revision + 1 ||
    !integer(a.misses) || !integer(b.misses) || a.complete !== false || b.complete !== false ||
    !acceptedTurn(before, after)
  ) return null;

  // A wrong puzzle choice is game feedback only, even at the unknown Relay.
  if (event.type === 'miss' && b.step === a.step && b.misses === a.misses + 1) {
    return { kind: 'blocked', station, caption: 'Game · ' + station.name + ' stays closed · two knocks' };
  }

  // Replaying the same tape cannot produce a second historical result.
  const tape = after.evidence;
  if (
    event.type !== 'pass' || b.run !== 1 || a.step !== 2 || b.step !== 3 || b.misses !== a.misses ||
    !selectedJob(before.evidence) || !selectedJob(tape) ||
    !Array.isArray(before.evidence.frames) || before.evidence.frames.length !== 3 ||
    !Array.isArray(tape.frames) || tape.frames.length !== 4 ||
    before.evidence.frames[2]?.status !== 'unknown' || before.evidence.frames[2].check !== 'unknown'
  ) return null;
  if (b.handoff !== undefined) {
    const offer = b.handoff;
    if (offer?.run !== b.run || offer.step !== b.step || offer.from !== a.turn ||
        offer.to !== b.turn || b.turn !== 1 - a.turn || !offer.id || offer.id === a.handoff.id ||
        offer.acceptedAt !== null || offer.acceptedRevision !== null) return null;
  } else if (after.epoch !== undefined) return null;
  const f = tape.frames[3];
  if (
    f?.source !== 'public-replay' || f.authority !== 'none' ||
    f.at !== Date.parse('2026-12-17T22:53:05Z') || f.status !== 'checked' ||
    f.execution !== 'finished' || f.check !== 'passed' || f.phantomClaim !== 'unknown' ||
    f.publication !== 'unknown' || f.commit !== undefined || f.age !== undefined
  ) return null;
  return { kind: 'verified', station: stations[3], caption: 'Public replay · Fast gate passed · rising bell' };
}

export function instrument(changed, unavailable) {
  let session;
  let focused = false;
  let volume = 58;
  const last = { shift: -Infinity, blocked: -Infinity, verified: -Infinity, movement: -Infinity };

  function mute(immediate = false) {
    const old = session;
    if (!old) return;
    session = null;
    changed(false);
    const { context, mixer } = old;
    context.onstatechange = null;
    const release = () => {
      try {
        mixer?.dispose();
      } catch {
        // Even a partially started voice is released when we close the graph.
      }
      if (context.state !== 'closed') void context.close().catch(() => {});
    };
    if (immediate || !mixer || context.state !== 'running') return release();
    try {
      mixer.level(0);
      setTimeout(release, 35);
    } catch {
      release();
    }
  }

  async function toggle(event) {
    if (session) return mute();
    if (!(event instanceof Event) || !event.isTrusted || event.type !== 'click' ||
        !event.currentTarget || document.hidden) return;
    let current;
    try {
      const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      const context = new Audio({ latencyHint: 'interactive' });
      session = current = { context };
      await context.resume();
      if (session !== current) return;
      if (context.state !== 'running' || document.hidden) return mute(true);
      current.mixer = createMixer(context);
      if (focused) current.mixer.focus(true);
      current.mixer.level(volume / 100, context.currentTime, 0.16);
      context.onstatechange = () => {
        if (session === current && context.state !== 'running') mute(true);
      };
      changed(true);
    } catch {
      if (current && session !== current) return;
      mute(true);
      unavailable();
    }
  }

  // A failing output device must never reject a room packet or close its stream.
  function output(send) {
    if (!session?.mixer) return;
    try {
      send(session.mixer);
    } catch {
      mute(true);
      unavailable();
    }
  }

  // Captions use the same timing and admission rules with or without audio.
  function focus(on) {
    if (on === focused) return '';
    focused = on;
    output((mixer) => mixer.focus(on));
    if (!on || document.hidden) return '';
    const now = performance.now();
    if (now - last.shift < 520) return 'Shift · room softens';
    last.shift = now;
    output((mixer) => mixer.play('shift'));
    return 'Shift · room softens · falling tone';
  }

  function play(cue, pan) {
    if (!cue || document.hidden || !['movement', 'blocked', 'verified'].includes(cue.kind)) return null;
    const now = performance.now();
    if (now - last.verified < 750) return null;
    if (cue.kind === 'movement' && (now - last.movement < 850 || now - last.blocked < 600)) return null;
    if (cue.kind === 'blocked' && now - last.blocked < 1200) return null;
    last[cue.kind] = now;
    output((mixer) => mixer.play(cue.kind, Number.isFinite(pan) ? Math.max(-0.82, Math.min(0.82, pan)) : 0));
    return cue;
  }

  return {
    toggle,
    mute,
    focus,
    play,
    get volume() {
      return volume;
    },
    set volume(value) {
      if (!Number.isFinite(value)) return;
      volume = Math.max(1, Math.min(100, value));
      output((mixer) => mixer.level(volume / 100));
    },
  };
}
