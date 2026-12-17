/**
 * The standard 52-card deck. A card is just a number 0-51:
 *   id = suit * 13 + rank      (suit 0-3, rank 0 = Ace ... 12 = King)
 * Everything else (colour, label, ordering) is derived from that number.
 */

export const SUITS = ['♠', '♥', '♦', '♣'];
export const RANK_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const DECK_SIZE = 52;
export const ACE = 0;
export const KING = 12;

export const cardId = (suit, rank) => suit * 13 + rank;
export const rankOf = (id) => id % 13;
export const suitOf = (id) => Math.floor(id / 13);
export const isRed = (id) => suitOf(id) === 1 || suitOf(id) === 2;
export const cardName = (id) => `${RANK_LABELS[rankOf(id)]}${SUITS[suitOf(id)]}`;

/** Ordered deck [0..51]. Pass it to shuffle() from core/rng.js. */
export const createDeck = () => Array.from({ length: DECK_SIZE }, (_, id) => id);
