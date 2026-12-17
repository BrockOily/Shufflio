/** Every tunable number and label for Solitaire lives here. */

export const STORAGE_PREFIX = 'cardhub.solitaire.';

export const SCORING = {
  standard: {
    wasteToTableau: 5,
    wasteToFoundation: 10,
    tableauToFoundation: 10,
    turnOverCard: 5,
    foundationToTableau: -15,
    recycleDrawOne: -100, // every time the waste is turned back into the stock
    recycleDrawThree: -20, // from the third recycle onward
    timeBonus: 700000, // divided by seconds taken, for wins slower than the threshold below
    timeBonusAfterSeconds: 30,
  },
  vegas: { buyIn: 52, perFoundationCard: 5 },
};

/** Scoring mode values used in settings and saved data, with their menu labels. */
export const SCORING_LABELS = { std: 'Standard', vegas: 'Vegas', none: 'Unscored' };

/** One leaderboard per draw-mode / scoring-mode combination. */
export const MODE_KEYS = ['1-std', '3-std', '1-vegas', '3-vegas', '1-none', '3-none'];
export const modeKey = (draw, scoring) => `${draw}-${scoring}`;
export const modeLabel = (key) => {
  const [draw, scoring] = key.split('-');
  return `Draw ${draw} ${SCORING_LABELS[scoring]}`;
};

export const vegasWinnings = () => SCORING.vegas.perFoundationCard * 52 - SCORING.vegas.buyIn;

export const ANIMATION = {
  dealStaggerMs: 34,
  winCascadeDelayMs: 350,
  winPanelDelayMs: 5200,
  solveStepMs: 110,
  solveFastStepMs: 75, // used when the finish has many steps
};

export const SOLVER = {
  hintCap: 12000, // node limits keep hints responsive
  hintFullCap: 15000,
  hintDeepCap: 40000, // the first search of a game may run longer; it is only done once
  dealCap: 15000,
  searchBudgetMs: 6000, // how long "solvable deals only" may search before giving up
  maxDealAttempts: 150,
};
