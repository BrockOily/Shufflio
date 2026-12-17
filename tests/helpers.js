import { dealGame } from '../games/solitaire/deal.js';

export const options = (draw = 3, scoring = 'std') => ({ draw, scoring });
export const newDeal = (seed, draw = 3, scoring = 'std') => dealGame(seed, options(draw, scoring));
