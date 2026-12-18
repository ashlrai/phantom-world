const stage = document.getElementById('stage');
const announcement = document.getElementById('announcement');

function el(tag, css, value) {
  const item = document.createElement(tag);
  if (css) item.className = css;
  if (value !== undefined) item.textContent = value;
  return item;
}

function button(label, css, click) {
  const control = el('button', css, label);
  control.type = 'button';
  control.addEventListener('click', click);
  return control;
}

// The two local prints are a fixed presentation choice per card type.
function printCard(card) {
  const isPublic = card.kind === 'Public showcase';
  const picture = new DOMParser().parseFromString(isPublic ? art.day : art.dusk, 'image/svg+xml');
  const panel = el('article', 'print');
  const copy = el('div', 'copy');
  const label = el('div', 'tag mono', card.kind);
  const title = el('h2', '', card.title);
  title.tabIndex = -1;
  copy.append(label, title, el('p', '', card.description));
  if (isPublic) copy.append(el('code', '', card.repository));
  panel.append(document.importNode(picture.documentElement, true), copy);
  return panel;
}

function place(content, message, focus) {
  stage.replaceChildren(content);
  announcement.className = message ? 'status' : 'sr';
  announcement.textContent = message;
  if (focus) stage.querySelector(focus).focus();
  if (focus === 'h2') window.scrollTo(0, 0);
}
