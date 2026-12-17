import { modeKey } from './config.js';

const EMPTY_STATS = { played: 0, wins: 0, streak: 0, maxStreak: 0, fastestWin: 0, hints: 0, winsWithoutHints: 0 };
const LEADERBOARD_SIZE = 10;

/** Lifetime statistics and the personal leaderboards, persisted in the store. */
export class Records {
  constructor(store) {
    this.store = store;
  }

  get stats() {
    return { ...EMPTY_STATS, ...this.store.get('stats', {}) };
  }

  #update(change) {
    const stats = this.stats;
    change(stats);
    this.store.set('stats', stats);
  }

  gameStarted() {
    this.#update((s) => { s.played++; });
  }

  /** A game was left unfinished (a new deal was started): the win streak ends. */
  gameAbandoned() {
    this.#update((s) => { s.streak = 0; });
  }

  hintUsed() {
    this.#update((s) => { s.hints++; });
  }

  leaderboard(mode) {
    return this.store.get('leaderboard', {})[mode] ?? [];
  }

  /** Records a win and returns its leaderboard rank (0 = best), or -1 if outside the top 10. */
  recordWin(state, playerName) {
    this.#update((s) => {
      s.wins++;
      s.streak++;
      s.maxStreak = Math.max(s.maxStreak, s.streak);
      s.fastestWin = s.fastestWin ? Math.min(s.fastestWin, state.seconds) : state.seconds;
      if (!state.hints) s.winsWithoutHints++;
    });

    const entry = {
      name: playerName,
      score: state.finalScore,
      time: state.seconds,
      moves: state.moves,
      hints: state.hints,
      seed: state.seed,
      date: Date.now(),
    };
    const key = modeKey(state.draw, state.scoring);
    const all = this.store.get('leaderboard', {});
    const ranked = [...(all[key] ?? []), entry].sort((a, b) => b.score - a.score || a.time - b.time);
    all[key] = ranked.slice(0, LEADERBOARD_SIZE);
    this.store.set('leaderboard', all);

    const rank = ranked.indexOf(entry);
    return rank < LEADERBOARD_SIZE ? rank : -1;
  }
}
