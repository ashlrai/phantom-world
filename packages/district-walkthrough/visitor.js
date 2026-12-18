// Consume only the two already-public snapshots. There is no role selector,
// identity, membership, queue or connection to another page.
let cards = data.start.cards;
let selected = cards[0];
const pending = new Set();

function refresh() {
  const changed = cards.length !== data.next.cards.length;
  cards = data.next.cards;
  const remaining = new Set(cards.map((card) => card.kind));
  for (const kind of pending) {
    if (!remaining.has(kind)) pending.delete(kind);
  }
  selected = cards.find((card) => card.kind === selected?.kind) ?? cards[0];
  show(changed ? 'Refreshed. Only current listings remain.' : 'Up to date.', 'h2');
}

function choices() {
  const bar = el('div', 'choices');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Choose a listing');
  for (const card of cards) {
    const control = button(card.title, '', () => {
      if (!cards.includes(card)) return;
      selected = card;
      show('', '.choices [aria-pressed=true]');
    });
    control.setAttribute('aria-pressed', String(card === selected));
    bar.append(control);
  }
  return bar;
}

function receipt(card) {
  const panel = el('aside', 'panel');
  const requested = pending.has(card.kind);
  const heading = el('h3', '', requested ? 'Request pending' : 'Just visiting');
  heading.tabIndex = -1;
  panel.append(el('span', 'mono', 'Local rehearsal'), heading,
    el('p', '', requested
      ? 'Nothing was sent. This request grants no access, approval or room seat.'
      : 'Try a simulated request. Nothing is sent and no access is granted.'));
  if (!requested) {
    panel.append(button('Request an invite', 'primary', () => {
      if (card !== selected || pending.has(card.kind)) return;
      pending.add(card.kind);
      show('Pending in this example only.', 'h3');
    }));
  }
  const note = el('div', 'note');
  const showcase = card.kind === 'Public showcase';
  note.append(el('strong', '', showcase ? 'Maintainer opted in' : 'Approved copy only'),
    el('p', '', showcase
      ? 'This fictional project is public. Its maintainer also chose to show it here.'
      : 'Only the hand-written storefront is visible. The underlying project stays private.'));
  panel.append(note);
  return panel;
}

function show(message = '', focus) {
  const scene = el('div', 'scene');
  if (cards.length > 1) scene.append(choices());
  const grid = el('div', 'grid');
  const panel = selected ? receipt(selected) : el('aside', 'panel');
  if (selected) grid.append(printCard(selected));
  else {
    const title = el('h2', '', 'No public listings');
    title.tabIndex = -1;
    grid.append(title);
  }
  const update = el('div', 'note');
  update.append(el('p', '', cards.length > data.next.cards.length
    ? 'The next sample shows what happens after a withdrawal.'
    : 'You’re viewing the latest sample in this file.'),
    button('Refresh sample', 'refresh', refresh));
  panel.append(update);
  grid.append(panel);
  scene.append(grid);
  place(scene, message, focus);
}

show();
// Discard the local bootstrap from the live DOM. A saved file still contains
// its original public snapshots. Only a new build can omit old source bytes.
document.currentScript.remove();
