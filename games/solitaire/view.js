import { $, formatTime } from '../../shared/core/utils.js';
import { CardTable } from '../../shared/cards/card-table.js';
import { playWinCascade } from '../../shared/fx/win-cascade.js';
import { ANIMATION, SCORING } from './config.js';
import { STOCK, WASTE, FOUNDATIONS, TABLEAU, faceDownCount, foundationCounts, isFoundation, topOf } from './rules.js';

// Layout proportions (fractions of card height / width)
const FACE_DOWN_GAP = 0.1;
const FACE_UP_GAP = 0.27;
const WASTE_FAN = 0.22;
const MAX_CARD_WIDTH = 118;
const CARD_ASPECT = 1.4;

/**
 * Draws a Klondike game: works out where every card goes and hands positions to the CardTable.
 * Board columns 0-6 hold the tableau; the top row uses column 0 (stock), 1 (waste), 3-6 (foundations).
 */
export class SolitaireView {
  constructor() {
    this.table = new CardTable($('#board'));
    for (const key of [STOCK, ...FOUNDATIONS, ...TABLEAU]) {
      this.table.addSlot(key, key === STOCK ? '↺' : isFoundation(key) ? 'A' : '');
    }
    this.layout = null;
    this.hud = { score: $('#hud-score'), time: $('#hud-time'), moves: $('#hud-moves'), hints: $('#hud-hints') };
    this.solveButton = $('#solve-button');
    this.pauseOverlay = $('#pause-overlay');
    this.home = $('#home');
  }

  /** Measures the board and sizes cards and pile outlines to fit. */
  #measure() {
    const { width, height } = this.table.measure();
    const gap = Math.max(4, width * 0.012);
    const cardW = Math.min(Math.floor((width - gap * 8) / 7), MAX_CARD_WIDTH);
    const cardH = Math.round(cardW * CARD_ASPECT);
    const margin = (width - (cardW * 7 + gap * 6)) / 2;
    this.layout = {
      width, height, gap, cardW, cardH, margin,
      columnX: (column) => margin + column * (cardW + gap),
      topRowY: gap * 1.5,
      tableauY: gap * 1.5 + cardH + gap * 2.5,
    };
    this.table.setCardSize(cardW, cardH);

    const L = this.layout;
    for (const key of [STOCK, ...FOUNDATIONS, ...TABLEAU]) {
      const column = key === STOCK ? 0 : isFoundation(key) ? 3 + Number(key[1]) : Number(key[1]);
      this.table.placeSlot(key, L.columnX(column), isFoundation(key) || key === STOCK ? L.topRowY : L.tableauY);
    }
  }

  /**
   * Puts every card where the state says. With `deal`, cards first sit on the stock and then fly out.
   */
  render(state, { selection = null, deal = false, reducedMotion = false } = {}) {
    this.#measure();
    if (deal && !reducedMotion) this.#startDealAnimation(state);
    this.#placeCards(state);
    this.table.cards.forEach((element) => element.classList.remove('selected'));
    if (selection) {
      state.piles[selection.pile].slice(selection.index).forEach((id) => this.table.cards[id].classList.add('selected'));
    }
  }

  #placeCards(state) {
    const { table, layout: L } = this;
    const { piles, faceUp } = state;
    const put = (id, x, y, z) => table.place(id, x, y, z, faceUp[id]);

    piles[STOCK].forEach((id, i) => put(id, L.columnX(0), L.topRowY, i));

    // Draw 3 fans the last few waste cards sideways so they can be read.
    const waste = piles[WASTE];
    const fanned = Math.min(state.draw, waste.length);
    waste.forEach((id, i) => {
      const offset = Math.max(0, i - (waste.length - fanned)) * L.cardW * WASTE_FAN;
      put(id, L.columnX(1) + offset, L.topRowY, i);
    });

    FOUNDATIONS.forEach((pile, f) => piles[pile].forEach((id, i) => put(id, L.columnX(3 + f), L.topRowY, i)));

    // Long columns squeeze their spacing so they never run off the bottom of the board.
    const available = L.height - L.tableauY - L.cardH - L.gap;
    TABLEAU.forEach((pile, column) => {
      const cards = piles[pile];
      const down = faceDownCount(state, pile);
      const up = cards.length - down;
      const downStep = L.cardH * FACE_DOWN_GAP;
      const upStep = L.cardH * FACE_UP_GAP;
      const needed = down * downStep + Math.max(up - 1, 0) * upStep;
      const squeeze = needed > available ? Math.max(available / needed, 0.3) : 1;
      let y = L.tableauY;
      cards.forEach((id, i) => {
        put(id, L.columnX(column), y, i);
        y += (faceUp[id] ? upStep : downStep) * squeeze;
      });
    });
  }

  /** Stack all cards on the stock with no transition, then let them glide out one by one. */
  #startDealAnimation(state) {
    const { table, layout: L } = this;
    table.cards.forEach((element) => {
      element.style.transition = 'none';
      element.classList.remove('face-up');
      element.style.transform = `translate3d(${L.columnX(0)}px, ${L.topRowY}px, 0)`;
    });
    void table.board.offsetWidth; // flush styles so the next change animates
    table.cards.forEach((element) => (element.style.transition = ''));

    TABLEAU.forEach((pile, column) => {
      state.piles[pile].forEach((id, row) => {
        const delay = (row * 7 + column) * ANIMATION.dealStaggerMs;
        table.cards[id].style.transitionDelay = `${delay}ms`;
        table.cards[id].firstElementChild.style.transitionDelay = `${delay + 260}ms`;
      });
    });
    setTimeout(() => table.cards.forEach((element) => {
      element.style.transitionDelay = '';
      element.firstElementChild.style.transitionDelay = '';
    }), 2600);
  }

  /** Which pile is under a board-relative point (used when dropping a dragged stack). */
  pileAt(x, y) {
    const L = this.layout;
    const column = Math.floor((x - L.margin + L.gap / 2) / (L.cardW + L.gap));
    if (column < 0 || column > 6) return null;
    if (y < L.tableauY - L.gap) return column > 2 ? FOUNDATIONS[column - 3] : null;
    return TABLEAU[column];
  }

  updateHud(state, { hideScore = false } = {}) {
    let score;
    if (hideScore || state.scoring === 'none') score = '—';
    else if (state.scoring === 'vegas') {
      const found = foundationCounts(state).reduce((a, b) => a + b, 0);
      score = `$${SCORING.vegas.perFoundationCard * found - SCORING.vegas.buyIn}`;
    } else score = state.score;
    this.hud.score.textContent = score;
    this.hud.time.textContent = formatTime(state.seconds);
    this.hud.moves.textContent = state.moves;
    this.hud.hints.textContent = state.hints;
  }

  showSolve(visible) {
    this.solveButton.hidden = !visible;
  }

  setPaused(paused) {
    this.table.board.classList.toggle('blurred', paused);
    this.pauseOverlay.hidden = !paused;
    if (paused) $('#resume-button').focus();
  }

  /** `info` is { continueLabel } when a game can be resumed, otherwise null. */
  setHome(open, continueLabel = null) {
    const button = $('#home-continue');
    button.hidden = !continueLabel;
    if (continueLabel) button.textContent = continueLabel;
    this.home.hidden = !open;
    document.body.classList.toggle('home-open', open);
  }

  /** Make a hint visible: glow the card to move and where it should go (or the stock). */
  flashHint(state, hint, durationMs = 1900) {
    const { table } = this;
    const targets = [];
    if (hint.type === 'draw') {
      const stock = state.piles[STOCK];
      targets.push(stock.length ? table.cards[topOf(stock)] : table.slots[STOCK]);
    } else {
      const destination = state.piles[hint.to];
      targets.push(table.cards[state.piles[hint.from][hint.index]]);
      targets.push(destination.length ? table.cards[topOf(destination)] : table.slots[hint.to]);
    }
    targets.forEach((element) => element.classList.add('hint'));
    setTimeout(() => targets.forEach((element) => element.classList.remove('hint')), durationMs);
  }

  playWin(state, isCancelled) {
    const cardIds = [];
    for (let rank = 12; rank >= 0; rank--) {
      for (const pile of FOUNDATIONS) {
        const id = state.piles[pile][rank];
        if (id !== undefined) cardIds.push(id);
      }
    }
    playWinCascade({ table: this.table, cardIds, isCancelled });
  }
}
