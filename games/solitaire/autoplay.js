/**
 * The "Solve" finish: when every tableau card is face-up, plan the rest of the game as plain
 * foundation moves (drawing through the stock when needed). planFinish() simulates it on a copy
 * of the state; the app then plays the returned steps one by one.
 */
import { canDraw, canPlaceOnFoundation, FOUNDATIONS, TABLEAU, STOCK, WASTE, isWon } from './rules.js';

/**
 * @returns array of steps { type: 'move', from, to } | { type: 'draw' }, or null if the finish
 *          is not available (face-down cards remain, or the stock can't be played out).
 */
export function planFinish(state) {
  if (state.won) return null;
  if (TABLEAU.some((pile) => state.piles[pile].some((id) => !state.faceUp[id]))) return null;

  const sim = {
    draw: state.draw,
    scoring: state.scoring,
    recycles: state.recycles,
    piles: Object.fromEntries(Object.entries(state.piles).map(([pile, cards]) => [pile, cards.slice()])),
  };
  const steps = [];
  const idleLimit = (sim.piles[STOCK].length + sim.piles[WASTE].length) * 3 + 8;
  let idleDraws = 0;

  for (let guard = 0; guard < 500; guard++) {
    if (isWon(sim)) return steps;

    let moved = false;
    for (const from of [WASTE, ...TABLEAU]) {
      const cards = sim.piles[from];
      if (!cards.length) continue;
      const id = cards[cards.length - 1];
      const to = FOUNDATIONS.find((pile) => canPlaceOnFoundation(sim, id, pile));
      if (to) {
        cards.pop();
        sim.piles[to].push(id);
        steps.push({ type: 'move', from, to });
        moved = true;
        idleDraws = 0;
        break;
      }
    }
    if (moved) continue;

    if (!canDraw(sim) || ++idleDraws > idleLimit) return null;
    if (sim.piles[STOCK].length) {
      for (let n = 0; n < sim.draw && sim.piles[STOCK].length; n++) sim.piles[WASTE].push(sim.piles[STOCK].pop());
    } else {
      sim.recycles++;
      sim.piles[STOCK] = sim.piles[WASTE].reverse();
      sim.piles[WASTE] = [];
    }
    steps.push({ type: 'draw' });
  }
  return null;
}
