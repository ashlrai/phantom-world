// Included only by the explicit owner build. No listener or browser requests.
function setupOwner(snapshot) {
  const entry = byId('owner-entry');
  const receipt = byId('worker-receipt');
  const state = byId('owner-state');
  byId('connection').textContent = snapshot.connected
    ? 'World connected at read · Room attachment unknown.'
    : 'World connection unconfirmed.';
  const update = attachCheck(snapshot, byId('worker-detail'), byId('forget'), state, () => {
    const source = snapshot.exercise ? 'Synthetic exercise' : 'Unsigned export';
    const work = snapshot.status === 'running' ? 'Matching worker observed' : 'Claim only, no worker observed';
    return ['Fresh · ' + source, work + ' · Sample ' + new Date(snapshot.sampled).toISOString() +
      ' · Revision ' + snapshot.revision + ' · Attempt ' + snapshot.attempt + ' (host assertion)'];
  }, 'Worker unknown');
  entry.onclick = () => {
    inspect();
    update();
    byId('meet').open = true;
    byId('setup').open = true;
    receipt.open = false;
    receipt.querySelector('summary').focus();
    byId('setup').scrollIntoView({ block: 'start' });
  };
  receipt.ontoggle = update;
}
setupOwner(ownerReading);
