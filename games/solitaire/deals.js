import { sleep } from '../../shared/core/utils.js';
import { SOLVER } from './config.js';
import { dealGame } from './deal.js';
import { isSolvable } from './solver.js';

/**
 * Looks for a deal the solver can win, starting at `seed` and trying consecutive seeds.
 * Yields to the browser between attempts so the page stays responsive, and gives up after
 * SOLVER.searchBudgetMs. Deterministic: the same seed and options always find the same deal,
 * which keeps "daily deal" identical for everyone.
 * @returns { seed, verified }  verified=false means it ran out of time (seed is the original).
 */
export async function findSolvableDeal(seed, options) {
  const startedAt = performance.now();
  for (let attempt = 0; attempt < SOLVER.maxDealAttempts && performance.now() - startedAt < SOLVER.searchBudgetMs; attempt++) {
    const candidate = (seed + attempt) >>> 0;
    if (isSolvable(dealGame(candidate, options), SOLVER.dealCap)) return { seed: candidate, verified: true };
    await sleep(0);
  }
  return { seed, verified: false };
}
