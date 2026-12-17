import test from 'node:test';
import assert from 'node:assert/strict';
import { SolitaireGame } from '../games/solitaire/game.js';
import { Records } from '../games/solitaire/records.js';
import { createStore } from '../shared/core/store.js';
import { options } from './helpers.js';

test('game: draw, undo and save/restore round-trip', () => {
  const game = SolitaireGame.create(11, options(3));
  const events = [];
  game.on('start', () => events.push('start'));
  game.on('change', () => events.push('change'));

  assert.ok(game.draw());
  assert.equal(game.state.piles.w.length, 3);
  assert.equal(game.state.moves, 1);
  assert.deepEqual(events, ['start', 'change']);

  const restored = SolitaireGame.restore(JSON.parse(JSON.stringify(game.toSave())));
  assert.deepEqual(restored.state.piles, game.state.piles);
  assert.equal(restored.undoStack.length, 1);

  assert.ok(game.undo());
  assert.equal(game.state.piles.w.length, 0);
  assert.equal(game.state.piles.s.length, 24);
});

test('game: corrupted or finished saves are rejected', () => {
  assert.equal(SolitaireGame.restore(null), null);
  assert.equal(SolitaireGame.restore({ version: 1, state: { piles: {} }, undo: [] }), null);
  const game = SolitaireGame.create(11, options());
  game.state.won = true;
  assert.equal(SolitaireGame.restore(game.toSave()), null);
});

test('hints are counted once per position', () => {
  const game = SolitaireGame.create(3, options());
  assert.equal(game.registerHint(), true);
  assert.equal(game.registerHint(), false);
  game.draw();
  assert.equal(game.registerHint(), true);
  assert.equal(game.state.hints, 2);
});

test('records: wins are ranked by score then time and capped at ten', () => {
  const records = new Records(createStore('records.test.'));
  const win = (score, seconds) => ({ draw: 3, scoring: 'std', finalScore: score, seconds, moves: 90, hints: 0, seed: 1 });
  assert.equal(records.recordWin(win(100, 200), 'A'), 0);
  assert.equal(records.recordWin(win(100, 100), 'B'), 0); // same score, faster
  assert.equal(records.recordWin(win(50, 100), 'C'), 2);
  for (let i = 0; i < 12; i++) records.recordWin(win(10 + i, 100), 'X');
  assert.equal(records.leaderboard('3-std').length, 10);
  assert.equal(records.stats.wins, 15);
  assert.equal(records.stats.winsWithoutHints, 15);
});
