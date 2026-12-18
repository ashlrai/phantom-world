// Exact editorial cuts from the existing Shift Tape. No new evidence or clocks.
const signalCuts = Object.freeze([30000, 42000, 56000]);

function chooseSignal(record, index, choice) {
  const cut = frame(record, signalCuts[index]);
  const stay = (message, feedback = 'blocked') => ({ index, cleared: false, message, feedback });
  if (!cut.valid) return stay('The record cannot be verified. The rail stays closed.');
  if (choice === 'clear') {
    if (cut.supported) return { index, cleared: true, message: '', feedback: 'clear' };
    return stay(cut.chapter === 3
      ? 'No new receipt tells us how the check ended.'
      : 'A passing check is not a merge.');
  }
  if (choice !== 'hold') return stay('The rail stays closed.');
  if (cut.supported) return stay('Inspect the matching merge before clearing.', 'held');
  if (index + 1 >= signalCuts.length) return stay('No later receipt. The rail stays closed.');
  return { index: index + 1, cleared: false, feedback: 'held', message: 'The next recorded receipt is ready.' };
}
