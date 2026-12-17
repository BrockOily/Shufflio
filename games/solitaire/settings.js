import { prefersReducedMotion } from '../../shared/core/utils.js';

const DEFAULTS = {
  draw: 3, // 1 or 3 cards turned from the stock at a time
  scoring: 'std', // 'std' | 'vegas' | 'none'
  name: 'Player', // shown on the leaderboard
  animations: true,
  solvableOnly: false, // only deal games a solver has proven winnable
};

/** Player preferences, saved to the store whenever they change. */
export class Settings {
  constructor(store) {
    this.store = store;
    Object.assign(this, DEFAULTS, store.get('settings', {}));
  }

  set(key, value) {
    this[key] = value;
    this.save();
  }

  save() {
    this.store.set('settings', this.toJSON());
  }

  reset() {
    Object.assign(this, DEFAULTS);
  }

  toJSON() {
    return Object.fromEntries(Object.keys(DEFAULTS).map((key) => [key, this[key]]));
  }

  /** True when animations should be skipped (setting off, or the OS asks for less motion). */
  get reducedMotion() {
    return !this.animations || prefersReducedMotion();
  }
}
