/**
 * Solitaire solver: a depth-first search with full knowledge of the deal (including face-down
 * cards). Given any position it either returns a winning line (a list of steps) or null.
 * It is used to prove a deal winnable and to power the smart hints.
 *
 * The search works on its own compact state (see startState), not on the game state.
 *
 * A step is one of:
 *   { type: 'foundation', from: 'waste' | columnNumber }   top card to its foundation
 *   { type: 'tableau', from: column, index, to: column }   move a run between columns
 *   { type: 'waste', to: column }                          waste card onto a column
 *   { type: 'draw' }                                       draw from the stock, or recycle the waste
 */
import { KING, rankOf, suitOf, isRed } from '../../shared/cards/deck.js';
import { FOUNDATIONS, TABLEAU, STOCK, WASTE } from './rules.js';

const COLUMNS = [0, 1, 2, 3, 4, 5, 6];

/** Converts a game state to the solver's compact state. */
export function startState(state) {
  const tableau = TABLEAU.map((pile) => state.piles[pile].slice());
  const faceDown = tableau.map((cards) => {
    let count = 0;
    while (count < cards.length && !state.faceUp[cards[count]]) count++;
    return count;
  });
  const found = [0, 0, 0, 0]; // cards on the foundation, per suit
  for (const pile of FOUNDATIONS) for (const id of state.piles[pile]) found[suitOf(id)]++;
  return {
    tableau, // columns, bottom to top
    faceDown, // face-down cards at the bottom of each column
    found,
    stock: state.piles[STOCK].slice(),
    waste: state.piles[WASTE].slice(),
    recycles: state.recycles,
  };
}

/** A fingerprint of a solver state, used to avoid searching the same position twice. */
export function stateKey(x, vegas) {
  const columns = x.tableau.map((cards, i) => `${x.faceDown[i]}:${cards.join('.')}`).join('|');
  return `${columns}/${x.found.join('')}/${x.stock.join('.')}/${x.waste.join('.')}${vegas ? `/${x.recycles}` : ''}`;
}

const copyState = (x) => ({
  tableau: x.tableau.map((cards) => cards.slice()),
  faceDown: x.faceDown.slice(),
  found: x.found.slice(),
  stock: x.stock.slice(),
  waste: x.waste.slice(),
  recycles: x.recycles,
});

/** After cards leave a column, fix its face-down count (the new top card is face-up). */
function settleColumn(x, column) {
  const length = x.tableau[column].length;
  x.faceDown[column] = length ? Math.min(x.faceDown[column], length - 1) : 0;
}

export function applyStep(x, step, drawCount) {
  switch (step.type) {
    case 'foundation': {
      const cards = step.from === 'waste' ? x.waste : x.tableau[step.from];
      x.found[suitOf(cards.pop())]++;
      if (step.from !== 'waste') settleColumn(x, step.from);
      break;
    }
    case 'tableau': {
      x.tableau[step.to].push(...x.tableau[step.from].splice(step.index));
      settleColumn(x, step.from);
      break;
    }
    case 'waste':
      x.tableau[step.to].push(x.waste.pop());
      break;
    case 'draw':
      if (x.stock.length) {
        for (let n = 0; n < drawCount && x.stock.length; n++) x.waste.push(x.stock.pop());
      } else {
        x.recycles++;
        x.stock = x.waste.reverse();
        x.waste = [];
      }
      break;
  }
}

/** The solver state after each step of a line, as fingerprints. keys[i] is the position before step i. */
export function planKeys(state, steps) {
  const x = startState(state);
  const vegas = state.scoring === 'vegas';
  const keys = [stateKey(x, vegas)];
  for (const step of steps) {
    applyStep(x, step, state.draw);
    keys.push(stateKey(x, vegas));
  }
  return keys;
}

const hasFaceUpTop = (x, column) => x.tableau[column].length > x.faceDown[column];

function canStack(x, id, column) {
  const cards = x.tableau[column];
  if (!cards.length) return rankOf(id) === KING;
  if (!hasFaceUpTop(x, column)) return false;
  const top = cards[cards.length - 1];
  return rankOf(top) === rankOf(id) + 1 && isRed(top) !== isRed(id);
}

/** A card is "safe" to send up when no tableau card could still need it as a base. */
function isSafeForFoundation(x, id) {
  const rank = rankOf(id);
  if (rank < 2) return true;
  const [firstOpposite, secondOpposite] = isRed(id) ? [0, 3] : [1, 2];
  return Math.min(x.found[firstOpposite], x.found[secondOpposite]) >= rank;
}

/**
 * Searches for a winning line.
 * @param cap         maximum positions to examine before giving up
 * @param strictness  0 = full search; 1 = skip pointless sideways moves; 2 = also limit stock
 *                    recycling. Stricter levels give shorter, cleaner lines but may find fewer wins.
 * @returns array of steps, or null if no win was found within the cap
 */
export function solve(state, { cap = 15000, strictness = 0 } = {}) {
  const vegas = state.scoring === 'vegas';
  const drawCount = state.draw;
  const recycleCap = Math.min(vegas ? (drawCount === 1 ? 0 : 2) : Infinity, strictness > 1 ? 2 : Infinity);
  const seen = new Set();
  let examined = 0;

  /** Sends every "safe" card to its foundation (never a mistake), recording the steps. */
  function playSafeFoundationMoves(x, steps) {
    let again = true;
    while (again) {
      again = false;
      for (const column of COLUMNS) {
        if (!hasFaceUpTop(x, column)) continue;
        const cards = x.tableau[column];
        const id = cards[cards.length - 1];
        if (x.found[suitOf(id)] === rankOf(id) && isSafeForFoundation(x, id)) {
          const step = { type: 'foundation', from: column };
          applyStep(x, step, drawCount);
          steps.push(step);
          again = true;
        }
      }
      const id = x.waste[x.waste.length - 1];
      if (id !== undefined && x.found[suitOf(id)] === rankOf(id) && isSafeForFoundation(x, id)) {
        const step = { type: 'foundation', from: 'waste' };
        applyStep(x, step, drawCount);
        steps.push(step);
        again = true;
      }
    }
  }

  /** Candidate steps from a position, best first. */
  function candidateSteps(x) {
    const foundation = [];
    const reveal = []; // moves that turn a face-down card over
    const fromWaste = [];
    const other = [];
    const draw = [];
    const firstEmpty = x.tableau.findIndex((cards) => !cards.length);

    for (const from of COLUMNS) {
      if (!hasFaceUpTop(x, from)) continue;
      const cards = x.tableau[from];
      const top = cards[cards.length - 1];
      if (x.found[suitOf(top)] === rankOf(top)) foundation.push({ type: 'foundation', from });

      // Move the whole face-up run, or just the top card.
      const starts = [x.faceDown[from]];
      if (cards.length - 1 > x.faceDown[from]) starts.push(cards.length - 1);
      for (const index of starts) {
        for (const to of COLUMNS) {
          if (to === from || !canStack(x, cards[index], to)) continue;
          if (!x.tableau[to].length && to !== firstEmpty) continue; // empty columns are interchangeable
          if (index === x.faceDown[from] && x.faceDown[from] === 0 && !x.tableau[to].length) continue; // pointless King shuffle
          const exposed = cards[index - 1];
          if (strictness > 0 && index > x.faceDown[from] && x.found[suitOf(exposed)] !== rankOf(exposed)) continue; // sideways move
          const step = { type: 'tableau', from, index, to };
          (index === x.faceDown[from] && x.faceDown[from] > 0 ? reveal : other).push(step);
        }
      }
    }

    const wasteTop = x.waste[x.waste.length - 1];
    if (wasteTop !== undefined) {
      if (x.found[suitOf(wasteTop)] === rankOf(wasteTop)) foundation.push({ type: 'foundation', from: 'waste' });
      for (const to of COLUMNS) {
        if (canStack(x, wasteTop, to) && (x.tableau[to].length || to === firstEmpty)) fromWaste.push({ type: 'waste', to });
      }
    }
    if (x.stock.length || (x.waste.length && x.recycles < recycleCap)) draw.push({ type: 'draw' });

    reveal.sort((a, b) => x.faceDown[b.from] - x.faceDown[a.from]); // dig the deepest column first
    return [...foundation, ...reveal, ...fromWaste, ...other, ...draw];
  }

  function search(x, path) {
    if (++examined > cap) return null;
    const safeMoves = [];
    playSafeFoundationMoves(x, safeMoves);
    path = path.concat(safeMoves);
    if (x.found.every((count) => count === 13)) return path;

    const key = stateKey(x, vegas);
    if (seen.has(key)) return null;
    seen.add(key);

    for (const step of candidateSteps(x)) {
      const next = copyState(x);
      applyStep(next, step, drawCount);
      const result = search(next, path.concat([step]));
      if (result) return result;
      if (examined > cap) return null;
    }
    return null;
  }

  return search(startState(state), []);
}

/** True if the solver can win the position (used to pick solvable deals). */
export const isSolvable = (state, cap) => solve(state, { cap }) !== null;
