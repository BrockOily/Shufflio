import { RANK_LABELS, SUITS, isRed, rankOf, suitOf } from './deck.js';
import { courtSvg } from './court-art.js';

const FIRST_COURT_RANK = 10; // J

/** Builds the DOM for one card: a flippable element with a face and a back. */
export function createCardElement(id) {
  const label = RANK_LABELS[rankOf(id)];
  const suit = SUITS[suitOf(id)];
  const isCourt = rankOf(id) >= FIRST_COURT_RANK;
  const corner = `${label}<br>${suit}`;

  const element = document.createElement('div');
  element.className = 'card';
  element.dataset.id = String(id);
  element.innerHTML = `
    <div class="card-inner">
      <div class="card-face${isRed(id) ? ' red' : ''}">
        <div class="corner">${corner}</div>
        <div class="card-center${isCourt ? ' court-center' : ''}">${isCourt ? courtSvg(label, suit) : suit}</div>
        <div class="corner corner-end">${corner}</div>
      </div>
      <div class="card-back"></div>
    </div>`;
  return element;
}
