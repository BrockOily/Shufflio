const DRAG_THRESHOLD_PX = 6;
const DOUBLE_TAP_MS = 350;

/**
 * Reusable mouse/touch/pen handling for card games: drag a card (or a stack), tap, double-tap.
 * It knows nothing about rules. The game supplies small hooks and this class does the pointer work.
 *
 * hooks = {
 *   isLocked()                     -> true while input should be ignored (paused, menu open...)
 *   locate(id)                     -> { pile, index } for a card, or null
 *   grabIds(pile, index)           -> array of card ids that move together, or null if not draggable
 *   pileAt(x, y)                   -> pile key under a board-relative point, or null
 *   drop(press, targetPile)        -> true if the game accepted the move
 *   onCardDown?(id)                -> return true to consume the press (e.g. clicking a stock pile)
 *   onSlotDown?(key)               -> pressed an empty pile outline
 *   onTap(press) / onDoubleTap(press)
 *   rerender()                     -> put cards back where the game says they belong
 * }
 * `press` is { id, pile, index, ids }.
 */
export class CardPointerController {
  #press = null;
  #lastTap = { id: -1, time: 0 };

  constructor(table, hooks) {
    this.table = table;
    this.hooks = hooks;
    table.board.addEventListener('pointerdown', (event) => this.#onDown(event));
    addEventListener('pointermove', (event) => this.#onMove(event));
    addEventListener('pointerup', (event) => this.#onUp(event));
    addEventListener('pointercancel', () => this.cancel());
  }

  /** Abort a drag in progress and snap cards back (used when the game pauses). */
  cancel() {
    const press = this.#press;
    this.#press = null;
    if (press?.dragging) {
      this.#endDrag(press);
      this.hooks.rerender();
    }
  }

  #onDown(event) {
    const { hooks } = this;
    if (hooks.isLocked()) return;

    const cardElement = event.target.closest('.card');
    const slotElement = event.target.closest('.slot');
    if (cardElement) {
      const id = Number(cardElement.dataset.id);
      if (hooks.onCardDown?.(id)) return;
      const place = hooks.locate(id);
      if (!place) return;
      this.#press = {
        id,
        ...place,
        ids: hooks.grabIds(place.pile, place.index),
        startX: event.clientX,
        startY: event.clientY,
        dragging: false,
      };
    } else if (slotElement) {
      hooks.onSlotDown?.(slotElement.dataset.key);
    }
  }

  #onMove(event) {
    const press = this.#press;
    if (!press) return;
    const dx = event.clientX - press.startX;
    const dy = event.clientY - press.startY;

    if (!press.dragging) {
      if (!press.ids || Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      press.dragging = true;
      press.elements = press.ids.map((id) => this.table.cards[id]);
      press.elements.forEach((element, i) => {
        element.classList.add('dragging');
        element.style.zIndex = String(900 + i);
      });
    }
    press.elements.forEach((element, i) => {
      const home = this.table.positionOf(press.ids[i]);
      element.style.transform = `translate3d(${home.x + dx}px, ${home.y + dy}px, 0)`;
    });
  }

  #onUp(event) {
    const press = this.#press;
    if (!press) return;
    this.#press = null;

    if (press.dragging) {
      this.#endDrag(press);
      const box = this.table.board.getBoundingClientRect();
      const target = this.hooks.pileAt(event.clientX - box.left, event.clientY - box.top);
      if (!(target && this.hooks.drop(press, target))) this.hooks.rerender();
      return;
    }

    const now = performance.now();
    const isDouble =
      press.ids && this.#lastTap.id === press.id && now - this.#lastTap.time < DOUBLE_TAP_MS;
    this.#lastTap = { id: press.id, time: now };
    if (isDouble) this.hooks.onDoubleTap(press);
    else this.hooks.onTap(press);
  }

  #endDrag(press) {
    press.elements.forEach((element) => element.classList.remove('dragging'));
  }
}
