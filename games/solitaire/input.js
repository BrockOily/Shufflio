import { CardPointerController } from '../../shared/ui/pointer-cards.js';
import { PILES, STOCK, canGrab } from './rules.js';

/**
 * Connects the reusable pointer controller to Klondike: which cards can be picked up, what a drop
 * or tap means. Tapping a card selects it; tapping where it can go moves it; double-tap plays it.
 */
export function attachInput(app) {
  const state = () => app.game.state;

  const locate = (id) => {
    for (const pile of PILES) {
      const index = state().piles[pile].indexOf(id);
      if (index >= 0) return { pile, index };
    }
    return null;
  };

  return new CardPointerController(app.view.table, {
    isLocked: () => app.inputLocked,
    locate,
    grabIds: (pile, index) => (canGrab(state(), pile, index) ? state().piles[pile].slice(index) : null),
    pileAt: (x, y) => app.view.pileAt(x, y),
    rerender: () => app.render(),

    onCardDown(id) {
      if (locate(id)?.pile !== STOCK) return false;
      app.draw();
      return true;
    },
    onSlotDown(key) {
      const { selection } = app.game;
      if (key === STOCK) app.draw();
      else if (selection && selection.pile !== key) app.game.move(selection.pile, selection.index, key);
    },
    drop: (press, target) => app.game.move(press.pile, press.index, target),

    onTap(press) {
      const { game } = app;
      const { selection } = game;
      if (selection && selection.pile !== press.pile && game.move(selection.pile, selection.index, press.pile)) return;
      game.select(press.ids ? { pile: press.pile, index: press.index } : null);
      app.render();
    },
    onDoubleTap(press) {
      app.game.select(null);
      app.autoPlay(press.pile, press.index);
    },
  });
}
