// Exact editorial cuts from the existing Shift Tape. No new evidence or clocks.
const signalCuts = Object.freeze([30000, 42000, 56000]);

function chooseSignal(record, index, choice) {
  const cut = frame(record, signalCuts[index]);
  const stay = (message) => ({ index, cleared: false, message });
  if (!cut.valid) return stay('The record cannot be verified. The rail stays closed.');
  if (choice === 'clear') {
    if (cut.supported) return { index, cleared: true, message: '' };
    return stay(cut.chapter === 3
      ? 'Still on hold. No new receipt tells us how the check ended.'
      : 'Still on hold. A passing check is not a merge.');
  }
  if (choice !== 'hold') return stay('The rail stays closed.');
  if (cut.supported) return stay('Still on hold by your choice. Inspect the matching merge before clearing.');
  if (index + 1 >= signalCuts.length) return stay('No later receipt. The rail stays closed.');
  return { index: index + 1, cleared: false, message: cut.chapter === 3
    ? 'Held through the gap. The next recorded receipt is now available.'
    : 'Held after the check. The next recorded receipt is now available.' };
}
