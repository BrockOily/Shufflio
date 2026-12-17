import { startBackground } from '../shared/fx/background.js';
import { escapeHtml } from '../shared/core/utils.js';
import { GAMES } from './games.js';

startBackground(document.getElementById('background'));

document.getElementById('game-list').innerHTML = GAMES.map(
  (game) => `
    <a class="game-card" href="${escapeHtml(game.path)}">
      <span class="game-suits">${game.suits ?? '♠'}</span>
      <h2>${escapeHtml(game.title)}</h2>
      <p>${escapeHtml(game.description)}</p>
      <span class="game-play">Play</span>
    </a>`,
).join('') + '<div class="game-card coming-soon"><span class="game-suits">♦♣</span><h2>More coming soon</h2><p>New games will appear here.</p></div>';
