import { createDeck } from '../../shared/cards/deck.js';
import { mulberry32, shuffle } from '../../shared/core/rng.js';
import { TABLEAU, emptyPiles } from './rules.js';

/**
 * Deals a new game from a seed: the same seed and options always give the same deal.
 * Seven columns of 1-7 cards (top card face-up), the rest face-down in the stock.
 */
export function dealGame(seed, { draw, scoring }) {
  const deck = shuffle(createDeck(), mulberry32(seed));
  const piles = emptyPiles();
  const faceUp = new Array(52).fill(false);

  for (let row = 0; row < 7; row++) {
    for (let column = row; column < 7; column++) {
      const id = deck.pop();
      piles[TABLEAU[column]].push(id);
      if (row === column) faceUp[id] = true;
    }
  }
  piles.s = deck;

  return {
    seed,
    draw, // cards turned per draw: 1 or 3
    scoring, // 'std' | 'vegas' | 'none'
    piles,
    faceUp,
    score: 0,
    moves: 0,
    recycles: 0, // times the waste has been turned back into the stock
    seconds: 0,
    started: false,
    won: false,
    rank: -1, // leaderboard position after a win (-1 = none)
    finalScore: 0,
    hints: 0,
    hintKeys: [], // fingerprints of positions a hint was already counted for
    verifiedSolvable: false,
    debug: false, // set by debug tools: nothing in such a game is recorded
  };
}
