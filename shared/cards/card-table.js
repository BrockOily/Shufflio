import { DECK_SIZE } from './deck.js';
import { createCardElement } from './card-element.js';

/**
 * A "card table": owns the DOM element for every card and for every pile outline ("slot"),
 * and knows how to put a card at an x/y position. It has no game rules; each game decides
 * where cards go and calls place(). Positions are in pixels relative to the board.
 *
 * Moving a card is just changing its CSS transform, so the browser animates it.
 */
export class CardTable {
  constructor(board) {
    this.board = board;
    this.cards = [];
    this.slots = {};
    this.positions = [];
    this.size = { width: 0, height: 0 }; // board size in px
    this.card = { width: 0, height: 0 }; // card size in px
    for (let id = 0; id < DECK_SIZE; id++) {
      const element = createCardElement(id);
      this.board.appendChild(element);
      this.cards.push(element);
      this.positions.push({ x: 0, y: 0 });
    }
  }

  /** Adds a pile outline. Slots are added before cards render on top because cards use z-index. */
  addSlot(key, label = '') {
    const element = document.createElement('div');
    element.className = 'slot';
    element.dataset.key = key;
    element.textContent = label;
    this.board.insertBefore(element, this.board.firstChild);
    this.slots[key] = element;
  }

  measure() {
    this.size = { width: this.board.clientWidth, height: this.board.clientHeight };
    return this.size;
  }

  setCardSize(width, height) {
    this.card = { width, height };
    this.board.style.setProperty('--card-w', `${width}px`);
    this.board.style.setProperty('--card-h', `${height}px`);
  }

  placeSlot(key, x, y) {
    const style = this.slots[key].style;
    style.left = `${x}px`;
    style.top = `${y}px`;
    style.width = `${this.card.width}px`;
    style.height = `${this.card.height}px`;
  }

  place(id, x, y, zIndex, faceUp) {
    const element = this.cards[id];
    this.positions[id] = { x, y };
    element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    element.style.zIndex = String(zIndex + 1);
    element.classList.toggle('face-up', faceUp);
  }

  positionOf(id) {
    return this.positions[id];
  }

  /** Removes leftover win-animation clones and un-hides the real cards. */
  clearEffects() {
    this.cards.forEach((element) => (element.style.visibility = ''));
    this.board.querySelectorAll('.fx').forEach((element) => element.remove());
  }
}
