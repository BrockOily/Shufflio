/** Tiny event emitter. `on` returns an unsubscribe function. */
export function createEmitter() {
  const handlers = new Map();
  return {
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event).add(handler);
      return () => handlers.get(event).delete(handler);
    },
    emit(event, ...args) {
      handlers.get(event)?.forEach((handler) => handler(...args));
    },
  };
}
