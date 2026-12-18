export function instrument() {
  let context,
    enabled = false;
  function play(kind) {
    if (!enabled) return;
    const notes = {
      enter: [220, 329.63, 440],
      ping: [659.25, 880],
      pass: [329.63, 493.88, 659.25],
      miss: [220, 196],
      finish: [220, 329.63, 440, 493.88, 659.25, 880],
    };
    (notes[kind] || [440]).forEach((hz, i) => {
      const t = context.currentTime + i * 0.115;
      const osc = context.createOscillator(),
        volume = context.createGain();
      osc.frequency.value = hz;
      volume.gain.setValueAtTime(0, t);
      volume.gain.linearRampToValueAtTime(0.055, t + 0.022);
      volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      osc.connect(volume).connect(context.destination);
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }
  return {
    play,
    toggle() {
      context ??= new AudioContext();
      context.resume();
      enabled = !enabled;
      if (enabled) play('enter');
      return enabled;
    },
  };
}
