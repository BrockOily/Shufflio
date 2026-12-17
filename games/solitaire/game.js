import { createEmitter } from '../../shared/core/emitter.js';
import { SCORING, vegasWinnings } from './config.js';
import { dealGame } from './deal.js';
import { moveCards, drawFromStock } from './moves.js';
import { HintEngine } from './hints.js';
import { PILES, isWon, isStuck } from './rules.js';

const SAVE_VERSION = 1;

/** Is this object a complete, consistent game state (e.g. loaded from storage)? */
function isValidState(state) {
  try {
    const ids = PILES.flatMap((pile) => state.piles[pile]);
    return ids.length === 52 && new Set(ids).size === 52 && ids.every((id) => id >= 0 && id < 52) && state.faceUp.length === 52;
  } catch {
    return false;
  }
}

/**
 * One game of Klondike: the state, the undo history and the things that change them.
 * It does not touch the DOM or storage. The app listens to its events:
 *   'change'  after any move/draw/undo      'start'  on the first move      'win'  when the game is won
 */
export class SolitaireGame {
  constructor(state, undoStack = []) {
    this.state = state;
    this.undoStack = undoStack; // JSON snapshots, newest last
    this.selection = null; // { pile, index } picked by tapping
    this.hints = new HintEngine();
    this.events = createEmitter();
  }

  static create(seed, options, verifiedSolvable = false) {
    const state = dealGame(seed, options);
    state.verifiedSolvable = verifiedSolvable;
    return new SolitaireGame(state);
  }

  /** Rebuilds a game from toSave() output, or returns null if the data is unusable. */
  static restore(saved) {
    if (!saved || saved.version !== SAVE_VERSION || !isValidState(saved.state) || saved.state.won) return null;
    return new SolitaireGame(saved.state, Array.isArray(saved.undo) ? saved.undo : []);
  }

  toSave() {
    return { version: SAVE_VERSION, state: this.state, undo: this.undoStack };
  }

  on(event, handler) {
    return this.events.on(event, handler);
  }

  get won() {
    return this.state.won;
  }

  /**
   * Runs `mutate` on the state as one undoable action. If it returns false nothing changed.
   * Handles the undo snapshot, move counter, first-move event and winning.
   */
  #act(mutate) {
    const { state } = this;
    if (state.won) return false;
    const before = this.#snapshot();
    if (mutate() === false) return false;

    this.undoStack.push(before);
    if (this.undoStack.length > 300) this.undoStack.shift();
    if (!state.started) {
      state.started = true;
      this.events.emit('start');
    }
    state.moves++;
    this.selection = null;
    this.events.emit('change');
    if (isWon(state)) this.#finish();
    return true;
  }

  move(from, index, to) {
    return this.#act(() => moveCards(this.state, from, index, to));
  }

  draw(options) {
    return this.#act(() => drawFromStock(this.state, options));
  }

  undo() {
    if (!this.undoStack.length || this.state.won) return false;
    Object.assign(this.state, JSON.parse(this.undoStack.pop()));
    this.selection = null;
    this.events.emit('change');
    return true;
  }

  tick() {
    this.state.seconds++;
  }

  select(selection) {
    this.selection = selection;
  }

  /**
   * Counts a hint for this position. Returns true only the first time for a given position,
   * so pressing Hint repeatedly (or after an undo back to the same position) counts once.
   */
  registerHint() {
    const { state } = this;
    const text = JSON.stringify([state.piles, state.recycles]);
    let fingerprint = 0;
    for (let i = 0; i < text.length; i++) fingerprint = (Math.imul(31, fingerprint) + text.charCodeAt(i)) | 0;
    if (state.hintKeys.includes(fingerprint)) return false;
    state.hintKeys.push(fingerprint);
    state.hints++;
    return true;
  }

  isStuck() {
    return isStuck(this.state);
  }

  /** Debug tools only: declare the game won as it stands. */
  forceWin() {
    if (!this.state.won) this.#finish();
  }

  #snapshot() {
    const { piles, faceUp, score, moves, recycles } = this.state;
    return JSON.stringify({ piles, faceUp, score, moves, recycles });
  }

  #finish() {
    const { state } = this;
    state.won = true;
    const standard = SCORING.standard;
    if (state.scoring === 'std' && state.seconds > standard.timeBonusAfterSeconds) {
      state.score += Math.round(standard.timeBonus / state.seconds);
    }
    state.finalScore = state.scoring === 'vegas' ? vegasWinnings() : state.score;
    this.events.emit('win');
  }
}
