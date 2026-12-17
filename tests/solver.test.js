import test from 'node:test';
import assert from 'node:assert/strict';
import { newDeal } from './helpers.js';
import { solve, startState, applyStep } from '../games/solitaire/solver.js';
import { HintEngine } from '../games/solitaire/hints.js';
import { planFinish } from '../games/solitaire/autoplay.js';
import { buildEndgame } from '../games/solitaire/debug.js';
import { moveCards, drawFromStock } from '../games/solitaire/moves.js';
import { isWon } from '../games/solitaire/rules.js';

globalThis.location ??= { hash: '' };

/** Replays a solver line on the compact state and checks it ends with every card on a foundation. */
test('solver: a returned line really wins', () => {
  let proven = 0;
  for (let seed = 1; seed <= 12 && proven < 3; seed++) {
    const state = newDeal(seed, 3);
    const line = solve(state, { cap: 40000 });
    if (!line) continue;
    proven++;
    const x = startState(state);
    for (const step of line) applyStep(x, step, state.draw);
    assert.deepEqual(x.found, [13, 13, 13, 13]);
  }
  assert.ok(proven >= 1, 'expected at least one solvable deal among 12');
});

test('hints: following only hints wins every deal the solver can win', () => {
  let wins = 0;
  let solvable = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const state = newDeal(seed, 1);
    const isSolvable = solve(state, { cap: 40000 }) !== null;
    const engine = new HintEngine();
    for (let step = 0; step < 1500 && !isWon(state); step++) {
      const hint = engine.next(state);
      if (!hint) break;
      const ok = hint.type === 'draw' ? drawFromStock(state, { charge: false }) : moveCards(state, hint.from, hint.index, hint.to);
      assert.ok(ok, 'a hint must always be a legal action');
    }
    if (isSolvable) { solvable++; if (isWon(state)) wins++; }
  }
  assert.equal(wins, solvable, 'every provably solvable deal should be won by following hints');
});

test('solve button: planFinish returns a plan that wins a staged endgame', () => {
  const state = buildEndgame({ draw: 3, scoring: 'std' });
  const steps = planFinish(state);
  assert.ok(steps && steps.length > 0);
  for (const step of steps) {
    if (step.type === 'draw') assert.ok(drawFromStock(state, { charge: false }));
    else assert.ok(moveCards(state, step.from, state.piles[step.from].length - 1, step.to));
  }
  assert.ok(isWon(state));
});

test('solve button: not offered while face-down cards remain', () => {
  assert.equal(planFinish(newDeal(3)), null);
});
