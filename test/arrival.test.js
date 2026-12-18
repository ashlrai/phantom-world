import assert from 'node:assert/strict';
import test from 'node:test';
import { firstAction } from '../public/arrival.js';
import { stations } from '../public/map.js';

// The HUD builds a new action and resets each station label on every mission change.
function setup({ fine = true, disabled = false } = {}) {
  const children = [], numbers = [];
  const doc = {
    defaultView: { matchMedia: () => ({ matches: fine }) },
    createElement: (tag) => ({
      tag, style: {},
      setAttribute(name, value) { this[name] = value; },
    }),
  };
  const button = doc.createElement('button');
  Object.assign(button, { ownerDocument: doc, disabled, prepend: (key) => children.unshift(key) });
  const label = { append: (number) => numbers.push(number) };
  return { button, label, children, numbers };
}

test('The operator and scout see their own station number without a new hit target', () => {
  for (const station of stations.slice(0, 2)) {
    const { button, label, numbers } = setup();
    firstAction(button, label, station, 0);
    assert.equal(numbers.length, 1);
    assert.equal(numbers[0].textContent, station.glyph);
    assert.equal(numbers[0]['aria-hidden'], 'true');
    assert.match(numbers[0].style.cssText, /pointer-events:\s*none/);
    assert.match(numbers[0].style.cssText, /position:\s*absolute/);
  }
});

test('The shortcut stays accessible while touch keeps the original button text', () => {
  for (const fine of [true, false]) {
    const { button, label, children } = setup({ fine });
    firstAction(button, label, stations[0], 0);
    assert.equal(button['aria-keyshortcuts'], 'E');
    assert.equal(children.length, fine ? 1 : 0);
    if (fine) {
      assert.equal(children[0].textContent, 'E');
      assert.equal(children[0]['aria-hidden'], 'true');
    }
  }
});

test('Walking, ready and later actions keep their ordinary controls', () => {
  for (const [revision, disabled] of [[0, true], [1, false]]) {
    const { button, label, children, numbers } = setup({ disabled });
    firstAction(button, label, stations[0], revision);
    assert.equal(button['aria-keyshortcuts'], undefined);
    assert.deepEqual([children, numbers], [[], []]);
  }
});
