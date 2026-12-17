import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeck, cardId, rankOf, suitOf, isRed } from '../shared/cards/deck.js';
import { mulberry32, shuffle, dateSeed } from '../shared/core/rng.js';
import { createStore } from '../shared/core/store.js';

test('deck: 52 unique cards, ids round-trip', () => {
  const deck = createDeck();
  assert.equal(new Set(deck).size, 52);
  for (const id of deck) assert.equal(cardId(suitOf(id), rankOf(id)), id);
  assert.ok(isRed(cardId(1, 4)) && isRed(cardId(2, 4)) && !isRed(cardId(0, 4)) && !isRed(cardId(3, 4)));
});

test('rng: same seed gives the same shuffle, different seeds differ', () => {
  const a = shuffle(createDeck(), mulberry32(42));
  const b = shuffle(createDeck(), mulberry32(42));
  const c = shuffle(createDeck(), mulberry32(43));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.equal(new Set(a).size, 52);
  assert.match(String(dateSeed(new Date(2026, 11, 16))), /^20261216$/);
});

test('store: works without localStorage and clear() empties it', () => {
  const store = createStore('test.');
  store.set('a', { n: 1 });
  assert.deepEqual(store.get('a'), { n: 1 });
  assert.equal(store.get('missing', 7), 7);
  store.clear();
  assert.equal(store.get('a', null), null);
});
