/**
 * Debug tools. Open the page with #debug on the address to enable them (see the Menu).
 * Games touched by these tools are flagged state.debug = true, and nothing in a flagged game
 * (or anything played while #debug is on) is saved or counted.
 */
import { dealGame } from './deal.js';
import { emptyPiles, FOUNDATIONS, TABLEAU, STOCK } from './rules.js';
import { planFinish } from './autoplay.js';
import { randomSeed } from '../../shared/core/rng.js';

export const isDebugUrl = () => location.hash.toLowerCase() === '#debug';

/**
 * A staged endgame: every tableau card face-up, each foundation filled to a random height, and a
 * few cards left in the stock. Retried until the Solve button's planner accepts it.
 */
export function buildEndgame(options) {
  let state;
  for (let attempt = 0; attempt < 40; attempt++) {
    state = dealGame(randomSeed(), options);
    const piles = emptyPiles();
    const faceUp = new Array(52).fill(true);
    const remaining = [];

    for (let suit = 0; suit < 4; suit++) {
      const height = Math.floor(Math.random() * 9);
      for (let rank = 0; rank < height; rank++) piles[FOUNDATIONS[suit]].push(suit * 13 + rank);
      for (let rank = height; rank < 13; rank++) remaining.push(suit * 13 + rank);
    }

    const stockCount = attempt < 30 ? 2 + Math.floor(Math.random() * 4) : 0;
    for (let i = 0; i < stockCount && remaining.length; i++) {
      const [id] = remaining.splice(Math.floor(Math.random() * remaining.length), 1);
      piles[STOCK].push(id);
      faceUp[id] = false;
    }
    // Columns sorted high to low so the smallest cards are on top and everything is reachable.
    remaining.sort((a, b) => (b % 13) - (a % 13) || Math.random() - 0.5);
    remaining.forEach((id, i) => piles[TABLEAU[i % 7]].push(id));

    Object.assign(state, { piles, faceUp, debug: true });
    if (planFinish(state)) break;
  }
  return state;
}

/** A finished position: all four foundations complete. */
export function buildWonPosition(options) {
  const state = dealGame(1, options);
  const piles = emptyPiles();
  for (let suit = 0; suit < 4; suit++) {
    for (let rank = 0; rank < 13; rank++) piles[FOUNDATIONS[suit]].push(suit * 13 + rank);
  }
  Object.assign(state, { piles, faceUp: new Array(52).fill(true), debug: true, started: true });
  return state;
}
