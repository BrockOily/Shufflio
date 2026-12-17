/**
 * Klondike rules as pure functions of the game state (no DOM, no globals).
 *
 * State shape (see deal.js):
 *   state.piles   { s: stock, w: waste, f0..f3: foundations, t0..t6: tableau }, each an array of card ids
 *                 where the LAST element is the top card
 *   state.faceUp  boolean per card id
 *
 * A move is { from: pileKey, index, to: pileKey }: every card from `index` up to the top of `from`
 * moves onto `to`.
 */
import { KING, rankOf, suitOf, isRed, SUITS } from '../../shared/cards/deck.js';

export const STOCK = 's';
export const WASTE = 'w';
export const FOUNDATIONS = ['f0', 'f1', 'f2', 'f3'];
export const TABLEAU = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
export const PILES = [STOCK, WASTE, ...FOUNDATIONS, ...TABLEAU];

export const isFoundation = (pile) => pile[0] === 'f';
export const isTableau = (pile) => pile[0] === 't';
export const topOf = (cards) => cards[cards.length - 1];

export const emptyPiles = () => Object.fromEntries(PILES.map((pile) => [pile, []]));

/** Number of face-down cards at the bottom of a tableau column. */
export function faceDownCount(state, pile) {
  const cards = state.piles[pile];
  let count = 0;
  while (count < cards.length && !state.faceUp[cards[count]]) count++;
  return count;
}

/** How many cards of each suit are on the foundations, indexed by suit. */
export function foundationCounts(state) {
  const counts = SUITS.map(() => 0);
  for (const pile of FOUNDATIONS) for (const id of state.piles[pile]) counts[suitOf(id)]++;
  return counts;
}

/** Tableau: build down in alternating colours; only a King goes on an empty column. */
export function canPlaceOnTableau(state, id, pile) {
  const cards = state.piles[pile];
  if (!cards.length) return rankOf(id) === KING;
  const top = topOf(cards);
  return state.faceUp[top] && rankOf(top) === rankOf(id) + 1 && isRed(top) !== isRed(id);
}

/** Foundation: build up by suit from the Ace. */
export function canPlaceOnFoundation(state, id, pile) {
  const cards = state.piles[pile];
  if (!cards.length) return rankOf(id) === 0;
  const top = topOf(cards);
  return suitOf(top) === suitOf(id) && rankOf(id) === rankOf(top) + 1;
}

/** Can the card at `index` in `pile` be picked up (with everything on top of it)? */
export function canGrab(state, pile, index) {
  const cards = state.piles[pile];
  if (pile === STOCK || index < 0 || index >= cards.length) return false;
  if (pile === WASTE || isFoundation(pile)) return index === cards.length - 1;
  return state.faceUp[cards[index]];
}

export function canMove(state, from, index, to) {
  if (from === to || !canGrab(state, from, index)) return false;
  const cards = state.piles[from];
  const id = cards[index];
  if (isFoundation(to)) return index === cards.length - 1 && !isFoundation(from) && canPlaceOnFoundation(state, id, to);
  return isTableau(to) && canPlaceOnTableau(state, id, to);
}

/** Every legal move, including pointless ones. */
export function legalMoves(state) {
  const moves = [];
  for (const from of PILES.slice(1)) {
    for (let index = 0; index < state.piles[from].length; index++) {
      for (const to of PILES.slice(2)) {
        if (canMove(state, from, index, to)) moves.push({ from, index, to });
      }
    }
  }
  return moves;
}

/** Legal moves worth suggesting: no pulling cards off foundations, no shuffling a run sideways for nothing. */
export function usefulMoves(state) {
  return legalMoves(state).filter(({ from, index, to }) => {
    if (isFoundation(from)) return false;
    if (isTableau(from) && isTableau(to)) {
      const pointless = state.piles[to].length
        ? index > 0 && state.faceUp[state.piles[from][index - 1]]
        : index === 0;
      if (pointless) return false;
    }
    return true;
  });
}

/** Vegas scoring limits how often the waste may be turned over again. */
export function recycleLimit(state) {
  if (state.scoring !== 'vegas') return Infinity;
  return state.draw === 1 ? 0 : 2;
}

export function canDraw(state) {
  return state.piles.s.length > 0 || (state.piles.w.length > 0 && state.recycles < recycleLimit(state));
}

/** Would drawing through the stock ever put a playable card on top of the waste? */
export function stockHelps(state) {
  if (!canDraw(state)) return false;
  let stock = state.piles.s.slice();
  let waste = state.piles.w.slice();
  let recycles = state.recycles;
  const limit = (stock.length + waste.length) * 2 + 6;
  const playable = (id) =>
    FOUNDATIONS.some((pile) => canPlaceOnFoundation(state, id, pile)) ||
    TABLEAU.some((pile) => canPlaceOnTableau(state, id, pile));

  for (let i = 0; i < limit; i++) {
    if (!stock.length) {
      if (!waste.length || recycles >= recycleLimit(state)) return false;
      recycles++;
      stock = waste.reverse();
      waste = [];
    } else {
      for (let n = 0; n < state.draw && stock.length; n++) waste.push(stock.pop());
    }
    if (playable(waste[waste.length - 1])) return true;
  }
  return false;
}

export const isWon = (state) => FOUNDATIONS.every((pile) => state.piles[pile].length === 13);

/** No useful move and nothing to gain from the stock. */
export const isStuck = (state) => !usefulMoves(state).length && !stockHelps(state);
