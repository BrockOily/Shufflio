import { SCORING } from './config.js';
import { STOCK, WASTE, canMove, canDraw, isFoundation, isTableau, topOf } from './rules.js';

/**
 * Applies a move to the state (mutating it) and updates the score.
 * Returns false, changing nothing, if the move is illegal.
 */
export function moveCards(state, from, index, to) {
  if (!canMove(state, from, index, to)) return false;
  const source = state.piles[from];
  state.piles[to].push(...source.splice(index));

  const points = SCORING.standard;
  let delta = 0;
  if (from === WASTE) delta = isTableau(to) ? points.wasteToTableau : points.wasteToFoundation;
  else if (isTableau(from) && isFoundation(to)) delta = points.tableauToFoundation;
  else if (isFoundation(from)) delta = points.foundationToTableau;

  // Turn over the newly exposed card.
  if (isTableau(from) && source.length && !state.faceUp[topOf(source)]) {
    state.faceUp[topOf(source)] = true;
    delta += points.turnOverCard;
  }
  if (state.scoring === 'std') state.score = Math.max(0, state.score + delta);
  return true;
}

/**
 * Turns cards from the stock onto the waste, or recycles the waste back into the stock when
 * the stock is empty. `charge: false` skips the recycle penalty (used by the automatic finish).
 */
export function drawFromStock(state, { charge = true } = {}) {
  if (!canDraw(state)) return false;
  const stock = state.piles[STOCK];
  const waste = state.piles[WASTE];

  if (stock.length) {
    for (let n = 0; n < state.draw && stock.length; n++) {
      const id = stock.pop();
      state.faceUp[id] = true;
      waste.push(id);
    }
    return true;
  }

  state.recycles++;
  const points = SCORING.standard;
  if (charge && state.scoring === 'std' && (state.draw === 1 || state.recycles >= 3)) {
    const penalty = state.draw === 1 ? points.recycleDrawOne : points.recycleDrawThree;
    state.score = Math.max(0, state.score + penalty);
  }
  while (waste.length) {
    const id = waste.pop();
    state.faceUp[id] = false;
    stock.push(id);
  }
  return true;
}
