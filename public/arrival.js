// A small platform number sits above the existing label without moving its hit box.
// updateHud replaces the label text and button together on each mission change.
export function firstAction(button, label, station, revision) {
  if (revision || button.disabled) return;
  const doc = button.ownerDocument;
  button.setAttribute('aria-keyshortcuts', 'E');
  const number = doc.createElement('span');
  number.textContent = station.glyph;
  number.setAttribute('aria-hidden', 'true');
  number.style.cssText = `
    position:absolute; pointer-events:none; bottom:100%; left:50%;
    transform:translateX(-50%); padding:1px 6px;
    font:600 11px/14px var(--mono); color:var(--gold); background:var(--night);
    border:1px solid currentColor; border-bottom:0; border-radius:6px 6px 0 0;`;
  label.append(number);
  if (doc.defaultView.matchMedia('(pointer: fine)').matches) {
    const key = doc.createElement('kbd');
    key.textContent = 'E';
    key.setAttribute('aria-hidden', 'true');
    key.style.borderColor = '#54300780';
    button.prepend(key);
  }
}
