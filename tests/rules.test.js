import test from 'node:test';
import assert from 'node:assert/strict';
import { newDeal } from './helpers.js';
import { TABLEAU, canMove, canDraw, isWon, legalMoves, emptyPiles } from '../games/solitaire/rules.js';
import { moveCards, drawFromStock } from '../games/solitaire/moves.js';

test('deal: 28 tableau cards (1..7), 24 in stock, only column tops face-up, all 52 unique', () => {
  const state = newDeal(1);
  TABLEAU.forEach((pile, i) => {
    assert.equal(state.piles[pile].length, i + 1);
    state.piles[pile].forEach((id, j) => assert.equal(state.faceUp[id], j === i));
  });
  assert.equal(state.piles.s.length, 24);
  assert.equal(new Set(Object.values(state.piles).flat()).size, 52);
});

test('deal: same seed, same cards', () => {
  assert.deepEqual(newDeal(99).piles, newDeal(99).piles);
  assert.notDeepEqual(newDeal(99).piles, newDeal(100).piles);
});

test('draw 3 takes three cards; recycling restores the stock face-down', () => {
  const state = newDeal(5, 3);
  assert.ok(drawFromStock(state));
  assert.equal(state.piles.w.length, 3);
  while (state.piles.s.length) drawFromStock(state);
  const wasteSize = state.piles.w.length;
  assert.ok(drawFromStock(state));
  assert.equal(state.piles.s.length, wasteSize);
  assert.equal(state.piles.w.length, 0);
  assert.ok(state.piles.s.every((id) => !state.faceUp[id]));
});

test('vegas draw 1 allows a single pass through the stock', () => {
  const state = newDeal(5, 1, 'vegas');
  while (state.piles.s.length) drawFromStock(state);
  assert.equal(canDraw(state), false);
});

test('moves: illegal moves are rejected and change nothing', () => {
  const state = newDeal(7);
  const before = JSON.stringify(state);
  assert.equal(moveCards(state, 't0', 0, 't0'), false);
  assert.equal(moveCards(state, 's', 0, 't1'), false);
  assert.equal(JSON.stringify(state), before);
});

test('moves: a legal tableau move flips the exposed card and scores', () => {
  for (let seed = 1; seed < 200; seed++) {
    const state = newDeal(seed, 3);
    const move = legalMoves(state).find(({ from, to, index }) => from[0] === 't' && to[0] === 't' && index === state.piles[from].length - 1 && state.piles[from].length > 1);
    if (!move) continue;
    const exposed = state.piles[move.from][move.index - 1];
    assert.ok(canMove(state, move.from, move.index, move.to));
    assert.ok(moveCards(state, move.from, move.index, move.to));
    assert.equal(state.faceUp[exposed], true);
    assert.equal(state.score, 5);
    return;
  }
  assert.fail('no tableau move found in 200 deals');
});

test('isWon: only when all four foundations are full', () => {
  const state = newDeal(1);
  assert.equal(isWon(state), false);
  state.piles = emptyPiles();
  ['f0', 'f1', 'f2', 'f3'].forEach((pile, suit) => { for (let r = 0; r < 13; r++) state.piles[pile].push(suit * 13 + r); });
  assert.equal(isWon(state), true);
});
