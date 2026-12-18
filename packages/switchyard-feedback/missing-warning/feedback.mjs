// SPDX-License-Identifier: MIT
// This score describes a synthetic rehearsal. No host events or evidence are accepted.
function cue(state, icon, title, caption, notes = []) {
  return Object.freeze({ state, icon, title, caption, notes: Object.freeze(notes) });
}

export const score = Object.freeze([
  cue('waiting', '?', 'Two files, one line', 'The sorter sees the same warning on line 7 in two files. Can it keep both?'),
  cue('recoverable', '✓', 'Sample passed', 'Four easy reports match. None of them tests two files.', [740]),
  cue('recoverable', 'Ⅱ', 'Hold the decision', 'Only 4 of 16 reports checked. Inspect the two-file case.', [392, 392]),
  cue('failed', '×', 'Warning lost', 'The shortcut matched line and rule alone. It dropped b.js. Seven reports failed.', [370, 247, 165]),
  cue('recoverable', '↻', 'Repair the match', 'Include the file name. Keep batches separate and label every signal.'),
  cue('accepted', '✓', 'Repair verified', 'All 16 reports match. Budget, batch isolation and readable signals passed. Awaiting fit.', [523, 659, 784]),
  cue('accepted', '★', 'Sorter fitted', 'Both warnings survive. The simulated line now uses the full key.', [523, 659, 784, 1046]),
]);
const stale = cue('stale', '?', 'Result unavailable', 'The frame is missing or stale. No current result.');

// Remember the furthest reveal, even when muted. A review cannot become a new cue.
export function storyboard(render, sound) {
  let furthest = 0;
  return (index, origin = 'startup', event) => {
    const valid = Number.isInteger(index) && index >= 0 && index < score.length;
    const frame = valid ? score[index] : stale;
    const fresh = valid && index === furthest + 1 && origin === 'advance' && event?.isTrusted === true;
    if (valid) furthest = Math.max(furthest, index);
    const prefix = origin === 'restore' ? 'Restored · ' : origin === 'review' ? 'Replay · ' : '';
    render(frame, prefix);
    if (fresh && frame.notes.length) sound?.(frame);
  };
}

function strike(context, frequency, at, length, level, shape, voices) {
  const voice = context.createOscillator();
  const envelope = context.createGain();
  voice.type = shape;
  voice.frequency.value = frequency;
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(level, at + 0.008);
  envelope.gain.linearRampToValueAtTime(0, at + length);
  voice.connect(envelope);
  envelope.connect(context.destination);
  voices.add(voice);
  voice.onended = () => {
    voices.delete(voice);
    voice.disconnect();
    envelope.disconnect();
  };
  voice.start(at);
  voice.stop(at + length);
}

export function tones(button, level) {
  let context, timer;
  const voices = new Set();
  function stop() {
    for (const voice of voices) voice.disconnect();
    voices.clear();
  }
  function label(text, active = false) {
    button.textContent = text;
    button.setAttribute('aria-pressed', String(active));
  }
  function mute(failed = false) {
    const previous = context;
    context = undefined;
    clearTimeout(timer);
    stop();
    label(failed ? 'Retry sound' : 'Sound off');
    if (previous) {
      previous.onstatechange = null;
      previous.close().catch(() => {});
    }
  }
  button.onclick = async event => {
    if (!event.isTrusted || document.hidden) return;
    if (context) return mute();
    let selected;
    try {
      selected = new AudioContext();
      context = selected;
      label('Starting…');
      timer = setTimeout(() => { if (context === selected) mute(true); }, 4000);
      await selected.resume();
      if (context !== selected) return;
      clearTimeout(timer);
      if (document.hidden || selected.state !== 'running') return mute(true);
      label('Sound on', true);
      selected.onstatechange = () => {
        if (selected === context && selected.state !== 'running') mute();
      };
    } catch {
      if (selected === context) mute(true);
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) mute(); });
  globalThis.addEventListener('pagehide', () => mute());

  function play(frame) {
    if (document.hidden || context?.state !== 'running' || button.getAttribute('aria-pressed') !== 'true') return;
    try {
      const start = context.currentTime + 0.008;
      frame.notes.forEach((hz, i) => {
        strike(context, hz, start + i * 0.095, i === frame.notes.length - 1 ? 0.125 : 0.08,
          level.value === 'soft' ? 0.018 : 0.045, frame.state === 'failed' ? 'triangle' : 'sine', voices);
      });
    } catch {
      mute(true);
    }
  }
  return { play, stop };
}
