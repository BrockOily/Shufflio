/**
 * Namespaced localStorage with an in-memory fallback, so a game still works
 * when storage is blocked. Create one store per game: createStore('cardhub.solitaire.').
 */
export function createStore(prefix) {
  const memory = {};
  let unavailable = false;

  return {
    get unavailable() {
      return unavailable;
    },
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(prefix + key);
        if (raw !== null) return JSON.parse(raw);
      } catch {
        /* fall through to memory */
      }
      return key in memory ? memory[key] : fallback;
    },
    set(key, value) {
      memory[key] = value;
      try {
        localStorage.setItem(prefix + key, JSON.stringify(value));
      } catch {
        unavailable = true;
      }
    },
    /** Removes everything this store has written, in memory and in the browser. */
    clear() {
      for (const key of Object.keys(memory)) delete memory[key];
      unavailable = false;
      try {
        Object.keys(localStorage)
          .filter((key) => key.startsWith(prefix))
          .forEach((key) => localStorage.removeItem(key));
      } catch {
        /* storage unavailable: nothing to clear */
      }
    },
  };
}
