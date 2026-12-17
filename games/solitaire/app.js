/**
 * The Solitaire controller: wires the game, the view, input, storage and the UI chrome together.
 * Game rules live in rules.js/moves.js/game.js; drawing lives in view.js; this file decides what
 * happens when things occur (a move is made, the game is won, the tab loses focus...).
 */
import { $, sleep, formatTime } from '../../shared/core/utils.js';
import { createStore } from '../../shared/core/store.js';
import { randomSeed, dateSeed } from '../../shared/core/rng.js';
import { createActions } from '../../shared/ui/actions.js';
import { PanelHost } from '../../shared/ui/panel-host.js';
import { showToast, hideToast } from '../../shared/ui/toast.js';
import { initTooltips } from '../../shared/ui/tooltip.js';
import { startBackground } from '../../shared/fx/background.js';

import { STORAGE_PREFIX, ANIMATION } from './config.js';
import { Settings } from './settings.js';
import { Records } from './records.js';
import { SolitaireGame } from './game.js';
import { SolitaireView } from './view.js';
import { attachInput } from './input.js';
import { PANELS } from './panels.js';
import { planFinish } from './autoplay.js';
import { findSolvableDeal } from './deals.js';
import { buildEndgame, buildWonPosition, isDebugUrl } from './debug.js';
import { FOUNDATIONS, TABLEAU, WASTE, isWon } from './rules.js';

const CLOSE_BUTTON = '<div class="row"><button data-do="close">Close</button></div>';

export class SolitaireApp {
  constructor() {
    this.store = createStore(STORAGE_PREFIX);
    this.settings = new Settings(this.store);
    this.records = new Records(this.store);
    this.panels = new PanelHost();
    this.actions = createActions();
    this.view = new SolitaireView();
    this.game = null;
    this.flags = {
      homeOpen: false, // title screen showing
      onHold: false, // paused by the player (or automatically when the tab loses focus)
      searching: false, // looking for a solvable deal
      solving: false, // the automatic finish is playing
      wiped: false, // saved data was just cleared; don't write a save until the player acts
    };
    this.stuckWarned = false;
  }

  // ---------- derived state ----------

  /** Nothing is recorded (stats, records, autosave) in debug mode. */
  get recording() {
    return !isDebugUrl() && !this.game.state.debug;
  }
  /** The clock stops and moves wait. */
  get paused() {
    return this.flags.onHold || this.flags.homeOpen || this.flags.searching || this.panels.isOpen;
  }
  /** Player input is ignored (also while the automatic finish runs). */
  get inputLocked() {
    return this.paused || this.flags.solving;
  }

  // ---------- startup ----------

  start() {
    this.registerActions();
    initTooltips();
    this.background = startBackground($('#background'), () => !this.settings.reducedMotion);

    const saved = SolitaireGame.restore(this.store.get('save', null));
    this.attachGame(saved ?? SolitaireGame.create(randomSeed(), this.settings));
    this.input = attachInput(this);

    this.bindWindowEvents();
    setInterval(() => this.tick(), 1000);
    this.applyMotionPreference();
    this.refreshDebugBanner();
    this.showHome();
  }

  /** Makes `game` the current game and shows it. */
  attachGame(game, { deal = false } = {}) {
    this.game = game;
    this.stuckWarned = false;
    this.flags.onHold = false;
    this.view.setPaused(false);
    this.view.table.clearEffects();

    game.on('start', () => this.recording && this.records.gameStarted());
    game.on('change', () => this.onChange());
    game.on('win', () => this.onWin());
    this.render({ deal });
  }

  bindWindowEvents() {
    addEventListener('keydown', (event) => this.onKey(event));
    addEventListener('resize', () => this.render());
    addEventListener('blur', () => this.autoHold());
    addEventListener('pagehide', () => this.save());
    addEventListener('hashchange', () => { this.refreshDebugBanner(); this.render(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.autoHold();
      this.save();
    });
    document.addEventListener('change', (event) => {
      if (event.target.id === 'player-name') {
        this.settings.set('name', event.target.value.trim().slice(0, 16) || 'Player');
      }
    });
  }

  // ---------- rendering and saving ----------

  render({ deal = false } = {}) {
    const { state, selection } = this.game;
    this.view.render(state, { selection, deal, reducedMotion: this.settings.reducedMotion });
    this.refreshChrome();
  }

  /** HUD numbers and the Solve button. */
  refreshChrome() {
    const { state } = this.game;
    this.view.updateHud(state, { hideScore: !this.recording });
    const canSolve = !state.won && !this.flags.solving && !this.flags.onHold && planFinish(state) !== null;
    this.view.showSolve(canSolve);
  }

  save() {
    if (!this.flags.wiped && this.recording) this.store.set('save', this.game.toSave());
  }

  applyMotionPreference() {
    document.body.classList.toggle('reduced-motion', this.settings.reducedMotion);
    this.background?.redraw();
  }

  refreshDebugBanner() {
    document.body.classList.toggle('debug', isDebugUrl());
    $('#debug-ribbon').hidden = !isDebugUrl();
  }

  // ---------- game events ----------

  onChange() {
    this.flags.wiped = false;
    this.render();
    this.save();
    const { state } = this.game;
    if (!isWon(state) && !this.flags.solving) {
      const stuck = this.game.isStuck();
      if (stuck && !this.stuckWarned) showToast('No useful moves left. Undo, replay the deal or start a new one.');
      this.stuckWarned = stuck;
    }
  }

  onWin() {
    const { state } = this.game;
    state.rank = this.recording ? this.records.recordWin(state, this.settings.name) : -1;
    this.save();
    this.render();
    this.playFinish();
  }

  /** Win animation, then the result panel. Cancelled automatically if another game starts. */
  playFinish() {
    const game = this.game;
    const reduced = this.settings.reducedMotion;
    if (!reduced) {
      setTimeout(() => {
        if (this.game === game) this.view.playWin(game.state, () => this.game !== game);
      }, ANIMATION.winCascadeDelayMs);
    }
    setTimeout(() => {
      if (this.game === game) this.openPanel('win');
    }, reduced ? 200 : ANIMATION.winPanelDelayMs);
  }

  tick() {
    const { state } = this.game;
    if (!state.started || state.won || this.paused || document.hidden) return;
    this.game.tick();
    this.view.updateHud(state, { hideScore: !this.recording });
    if (state.seconds % 10 === 0) this.save();
  }

  // ---------- player commands ----------

  draw() {
    this.game.draw();
  }

  /** Double-tap: send a card to a foundation if it can go, otherwise (from the waste) to a column. */
  autoPlay(pile, index) {
    for (const to of FOUNDATIONS) if (this.game.move(pile, index, to)) return;
    if (pile === WASTE) for (const to of TABLEAU) if (this.game.move(pile, index, to)) return;
  }

  undo() {
    if (this.inputLocked) return;
    this.stuckWarned = false;
    this.game.undo();
  }

  hint() {
    if (this.inputLocked || this.game.won) return;
    const hint = this.game.hints.next(this.game.state);
    if (!hint) return showToast('No moves left. Undo or start a new deal.');
    showToast(hint.why, 2600);
    if (this.game.registerHint()) {
      if (this.recording) this.records.hintUsed();
      this.refreshChrome();
      this.save();
    }
    this.view.flashHint(this.game.state, hint);
  }

  async newGame(seed = randomSeed(), verified) {
    if (this.flags.searching) return;
    if (this.game.state.started && !this.game.won && this.recording) this.records.gameAbandoned();

    if (verified === undefined && this.settings.solvableOnly) {
      this.flags.searching = true;
      showToast('Finding a solvable deal…', 8000);
      const found = await findSolvableDeal(seed, this.settings);
      this.flags.searching = false;
      hideToast();
      seed = found.seed;
      verified = found.verified;
      if (!verified) showToast('Could not verify a solvable deal in time. Dealt a random one.');
    }

    this.flags.wiped = false;
    this.hideHome();
    this.panels.close();
    this.attachGame(SolitaireGame.create(seed, this.settings, Boolean(verified)), { deal: true });
    this.save();
  }

  /** Plays the automatic finish step by step (see autoplay.js). */
  async solve() {
    const game = this.game;
    const steps = planFinish(game.state);
    if (!steps || this.flags.solving || game.won) return;

    this.flags.solving = true;
    game.select(null);
    this.view.showSolve(false);
    const delay = this.settings.reducedMotion ? 12 : steps.length > 45 ? ANIMATION.solveFastStepMs : ANIMATION.solveStepMs;

    for (const step of steps) {
      while (this.paused && this.game === game) await sleep(120);
      if (this.game !== game) break;
      if (step.type === 'draw') game.draw({ charge: false }); // the automatic finish is penalty-free
      else game.move(step.from, game.state.piles[step.from].length - 1, step.to);
      await sleep(delay);
    }
    this.flags.solving = false;
    this.refreshChrome();
  }

  // ---------- pause, home and panels ----------

  setHold(on) {
    if (on === this.flags.onHold) return;
    if (on && (this.game.won || this.paused)) return;
    this.input.cancel();
    this.flags.onHold = on;
    this.view.setPaused(on);
    this.refreshChrome();
    if (on) this.save();
  }

  /** Pause when the player leaves the page, but only during a game in progress. */
  autoHold() {
    const { state } = this.game;
    if (state.started && !state.won) this.setHold(true);
  }

  showHome() {
    const { state } = this.game;
    const resumable = state.started && !state.won;
    this.flags.homeOpen = true;
    this.view.setHome(true, resumable ? `Continue (${formatTime(state.seconds)}, ${state.moves} moves)` : null);
  }

  hideHome() {
    this.flags.homeOpen = false;
    this.view.setHome(false);
  }

  openPanel(name, argument) {
    const html = PANELS[name](this, argument);
    this.panels.open(name === 'win' ? html : html + CLOSE_BUTTON, {
      transparent: name === 'win',
      dismissible: name !== 'win',
    });
  }

  clearAllData() {
    this.store.clear();
    this.settings.reset();
    this.flags.wiped = true;
    this.applyMotionPreference();
    this.attachGame(SolitaireGame.create(randomSeed(), this.settings));
    this.panels.close();
    this.showHome();
    showToast('All saved data cleared');
  }

  // ---------- keyboard ----------

  onKey(event) {
    if (event.key === 'Escape') {
      if (this.panels.isOpen) this.panels.close();
      else { this.game.select(null); this.render(); }
      return;
    }
    if (event.target.matches('input')) return;
    const key = event.key.toLowerCase();
    if (key === 'p') return this.setHold(!this.flags.onHold);
    if (this.inputLocked) return;
    if (key === 'u') this.undo();
    else if (key === 'h') this.hint();
    else if (key === ' ') { event.preventDefault(); this.draw(); }
    else if (key === 'n') this.newGame();
  }

  // ---------- actions: everything a button with data-do="..." can do ----------

  registerActions() {
    const reopenMenu = () => this.openPanel('menu');
    this.actions.register({
      undo: () => this.undo(),
      hint: () => this.hint(),
      solve: () => this.solve(),
      pause: () => this.setHold(!this.flags.onHold),
      unpause: () => this.setHold(false),
      menu: reopenMenu,
      close: () => this.panels.close(),
      resume: () => this.hideHome(),
      home: () => { this.panels.close(); this.showHome(); },
      new: () => this.newGame(),
      daily: () => this.newGame(dateSeed()),
      replay: () => this.newGame(this.game.state.seed, this.game.state.verifiedSolvable),
      setting: ({ key, value }) => {
        this.settings.set(key, key === 'draw' ? Number(value) : value);
        reopenMenu();
      },
      toggleSolvable: () => { this.settings.set('solvableOnly', !this.settings.solvableOnly); reopenMenu(); },
      toggleAnimations: () => { this.settings.set('animations', !this.settings.animations); this.applyMotionPreference(); reopenMenu(); },
      leaderboard: ({ mode }) => this.openPanel('leaderboard', mode),
      stats: () => this.openPanel('stats'),
      clearAsk: () => this.openPanel('clearData'),
      clearAll: () => this.clearAllData(),

      // Debug tools (menu shows them only when the address ends in #debug)
      debugEndgame: () => { this.panels.close(); this.adoptDebugGame(buildEndgame(this.settings)); },
      debugSolve: () => { this.panels.close(); planFinish(this.game.state) ? this.solve() : showToast('Solve is not available here. Try Jump to endgame.'); },
      debugWin: () => {
        this.panels.close();
        const game = this.adoptDebugGame(buildWonPosition(this.settings));
        game.state.moves = 1;
        game.forceWin();
      },
      debugReplay: () => {
        this.panels.close();
        if (!this.game.won) return showToast('Win a game first. Use Instant win.');
        this.adoptDebugGame(JSON.parse(JSON.stringify(this.game.state)));
        this.playFinish();
      },
    });
  }

  /** Swap in a staged position from the debug tools; it is flagged so nothing is recorded. */
  adoptDebugGame(state) {
    state.debug = true;
    state.started = true;
    const game = new SolitaireGame(state);
    this.attachGame(game);
    return game;
  }
}
