/**
 * Hints. HintEngine asks the solver for a winning line, then keeps handing out the next step of
 * that same line (so hints never contradict each other) and only re-solves if the player deviates.
 * If no line is found (unwinnable position or too deep), it falls back to rule-of-thumb advice
 * that uses only cards the player can see.
 *
 * A hint is { type: 'move', from, index, to, why } or { type: 'draw', why }.
 */
import { KING, rankOf, suitOf, isRed } from '../../shared/cards/deck.js';
import { SOLVER } from './config.js';
import { solve, startState, stateKey, planKeys } from './solver.js';
import {
  FOUNDATIONS, TABLEAU, STOCK, WASTE, topOf, faceDownCount, foundationCounts, usefulMoves, stockHelps, isTableau, isFoundation,
} from './rules.js';

const moveHint = (from, index, to, why) => ({ type: 'move', from, index, to, why });
const drawHint = (why) => ({ type: 'draw', why });

/** Which foundation slot should this card go to: the one already holding its suit, else an empty one. */
function foundationSlotFor(state, id) {
  const suit = suitOf(id);
  return (
    FOUNDATIONS.find((pile) => state.piles[pile].length && suitOf(state.piles[pile][0]) === suit) ??
    FOUNDATIONS.find((pile) => !state.piles[pile].length)
  );
}

/** Converts a solver step into a hint for the real board. */
function stepToHint(state, step) {
  switch (step.type) {
    case 'draw':
      return drawHint('Nothing better to play. Draw from the stock');
    case 'waste': {
      const isKing = rankOf(topOf(state.piles[WASTE])) === KING;
      return moveHint(WASTE, state.piles[WASTE].length - 1, TABLEAU[step.to],
        isKing ? 'Move the King into the empty column' : 'Play the waste card');
    }
    case 'foundation': {
      const from = step.from === 'waste' ? WASTE : TABLEAU[step.from];
      const cards = state.piles[from];
      return moveHint(from, cards.length - 1, foundationSlotFor(state, topOf(cards)), 'Send it to the foundation');
    }
    case 'tableau': {
      const from = TABLEAU[step.from];
      const below = step.index > 0 ? state.faceUp[state.piles[from][step.index - 1]] : null;
      const why = below === false ? 'Reveals a face-down card'
        : step.index === 0 ? 'Empties a column'
        : 'Opens up the card underneath';
      return moveHint(from, step.index, TABLEAU[step.to], why);
    }
  }
}

/**
 * Rule-of-thumb fallback, best first: safe foundation moves, then moves that reveal hidden cards
 * (most hidden cards first), then waste plays, then emptying a column, and drawing last.
 */
export function ruleBasedHint(state) {
  const counts = foundationCounts(state);
  const wasteTop = topOf(state.piles[WASTE]);
  const kingReady =
    (wasteTop !== undefined && rankOf(wasteTop) === KING) ||
    TABLEAU.some((pile) => {
      const down = faceDownCount(state, pile);
      return down > 0 && rankOf(state.piles[pile][down]) === KING;
    });

  let best = null;
  let bestScore = 0;
  const consider = (hint, score) => {
    if (score > bestScore) { best = hint; bestScore = score; }
  };

  for (const { from, index, to } of usefulMoves(state)) {
    const id = state.piles[from][index];
    if (isFoundation(to)) {
      const [a, b] = isRed(id) ? [0, 3] : [1, 2];
      const safe = rankOf(id) < 2 || Math.min(counts[a], counts[b]) >= rankOf(id);
      consider(moveHint(from, index, to, 'Send it to the foundation'), safe ? 100 : 25);
    } else if (from === WASTE) {
      const intoEmpty = !state.piles[to].length;
      consider(moveHint(from, index, to, intoEmpty ? 'Move the King into the empty column' : 'Play the waste card'), intoEmpty ? 45 : 50);
    } else {
      const down = faceDownCount(state, from);
      if (index === down && down > 0) consider(moveHint(from, index, to, 'Reveals a face-down card'), 80 + 4 * down);
      else if (index === 0) consider(moveHint(from, index, to, 'Empties a column'), kingReady ? 40 : 15);
      else consider(moveHint(from, index, to, 'Opens up the card underneath'), 10);
    }
  }
  if (stockHelps(state)) consider(drawHint('Nothing better to play. Draw from the stock'), 5);
  return best;
}

export class HintEngine {
  #plan = null; // { steps, keys }
  #failedKey = null; // position the solver already failed on
  #searchedDeep = false; // the first full search of a game is allowed to run longer

  /** The next hint for this position, or null if there is nothing useful left. */
  next(state) {
    const key = stateKey(startState(state), state.scoring === 'vegas');
    let index = this.#plan ? this.#plan.keys.indexOf(key) : -1;

    if (index < 0 || index >= this.#plan.steps.length) {
      this.#plan = null;
      index = 0;
      if (this.#failedKey !== key) {
        const fullCap = this.#searchedDeep ? SOLVER.hintFullCap : SOLVER.hintDeepCap;
        this.#searchedDeep = true;
        const steps =
          solve(state, { cap: SOLVER.hintCap, strictness: 2 }) ||
          solve(state, { cap: SOLVER.hintCap, strictness: 1 }) ||
          solve(state, { cap: fullCap });
        if (steps?.length) this.#plan = { steps, keys: planKeys(state, steps) };
        else this.#failedKey = key;
      }
    }
    if (this.#plan) {
      const hint = stepToHint(state, this.#plan.steps[index]);
      if (hint) return hint;
    }
    return ruleBasedHint(state);
  }

  reset() {
    this.#plan = null;
    this.#failedKey = null;
    this.#searchedDeep = false;
  }
}
