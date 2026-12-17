/**
 * The game library. To add a game: build it in games/<id>/ and add an entry here.
 * `path` is relative to the hub's index.html.
 */
export const GAMES = [
  {
    id: 'solitaire',
    title: 'Patience',
    description: 'Classic Klondike solitaire with hints, solvable deals, daily deals and personal records.',
    path: 'games/solitaire/index.html',
    suits: '♠♥',
  },
  { id: 'whist', title: 'Whist', description: 'Classic partnership Whist against three bot players.', path: 'games/whist/index.html', suits: '♠♣' },
];
