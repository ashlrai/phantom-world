// The Workshop owns proof verification and supplies its active run independently.
// This boundary consumes a presentation receipt, never a raw event or feed.
const keys = ['id', 'state', 'proof'];
const checks = ['complete', 'pinned', 'budget', 'improved', 'correct', 'isolated', 'accessible'];
function record(value, allowed) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => allowed.includes(key));
}
export function fromWorkshop(activeId, receipt) {
  if (!receipt) return null;
  if (receipt.state === 'historical') return { state: 'historical' };
  if (receipt.state === 'stale' || receipt.stale === true || receipt.current === false) return { state: 'stale' };
  if (!record(receipt, keys)) return { state: 'unknown' };
  if (typeof activeId !== 'string' || !activeId.trim() || receipt.id !== activeId) return { state: 'stale' };
  if (receipt.state === 'rejected') return { state: 'rejected' };
  if (receipt.state !== 'proven') return { state: 'unknown' };
  const proof = receipt.proof;
  if (!record(proof, ['id', ...checks]) || proof.id !== activeId) return { state: 'unknown' };
  if (!checks.every(key => Object.hasOwn(proof, key) && proof[key] === true)) return { state: 'rejected' };
  return { state: 'proven', id: activeId, proof: {
    id: proof.id, complete: proof.complete, pinned: proof.pinned, budget: proof.budget,
    improved: proof.improved, correct: proof.correct, isolated: proof.isolated, accessible: proof.accessible,
  } };
}
