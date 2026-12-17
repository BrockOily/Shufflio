/**
 * Panel content. Each function returns HTML for the modal dialog. Buttons use data-do="action",
 * which the app routes (see app.js registerActions). To add a panel: add a function here and
 * open it with app.openPanel('name').
 */
import { escapeHtml, formatTime } from '../../shared/core/utils.js';
import { MODE_KEYS, SCORING_LABELS, modeKey, modeLabel } from './config.js';
import { isDebugUrl } from './debug.js';

const SETTING_TIPS = {
  draw1: 'Turn one card at a time from the stock. Easier',
  draw3: 'Turn three cards at a time; only the top one is playable. Harder',
  scoringstd: 'Points for each move, penalties for recycling the stock, and a time bonus on a win',
  scoringvegas: '$52 buy-in and $5 for every card on a foundation, with limited passes through the stock',
  scoringnone: 'No score, just play',
};

const formatScore = (mode, value) => (mode.endsWith('vegas') ? `$${value}` : mode.endsWith('none') ? '—' : value);

function settingButton(settings, key, value, label) {
  const active = settings[key] === value ? 'on' : '';
  return `<button class="${active}" data-do="setting" data-key="${key}" data-value="${value}" data-tip="${SETTING_TIPS[key + value]}">${label}</button>`;
}

function debugSection() {
  return `
    <h2 style="font-size:20px;color:#ff8a98">Debug tools</h2>
    <div class="row">
      <button data-do="debugEndgame">Jump to endgame</button>
      <button data-do="debugSolve">Solve now</button>
      <button data-do="debugWin">Instant win</button>
      <button data-do="debugReplay">Replay finish</button>
    </div>
    <small>Nothing in debug mode is recorded.</small>`;
}

function menu(app) {
  const { settings, game, store } = app;
  const { state } = game;
  const scoringButtons = Object.entries(SCORING_LABELS)
    .map(([value, label]) => settingButton(settings, 'scoring', value, label))
    .join('');
  return `
    <h2>Patience</h2>
    <div class="row">
      <button data-do="new" data-tip="Abandon this game and start a new random deal">New deal</button>
      <button data-do="daily" data-tip="Today’s shared deal, identical for the whole day">Daily deal</button>
      <button data-do="replay" data-tip="Restart this exact deal from the beginning, with the same card order">Replay this deal</button>
    </div>
    <small>Applies to the next deal</small>
    <div class="row">
      ${settingButton(settings, 'draw', 1, 'Draw 1')}${settingButton(settings, 'draw', 3, 'Draw 3')}
      ${scoringButtons}
    </div>
    <div class="row">
      <button class="${settings.solvableOnly ? 'on' : ''}" data-do="toggleSolvable"
        data-tip="Every new deal is checked by a solver and only winnable deals are dealt. Dealing may take a moment">
        Solvable deals only: ${settings.solvableOnly ? 'on' : 'off'}</button>
    </div>
    <label>Name<input id="player-name" maxlength="16" value="${escapeHtml(settings.name)}"></label>
    <div class="row">
      <button data-do="leaderboard" data-tip="Your best results in each mode">Leaderboard</button>
      <button data-do="stats" data-tip="Your overall statistics">Stats</button>
      <button data-do="home" data-tip="Back to the title screen">Home</button>
      <button data-do="toggleAnimations" data-tip="Turn card animations on or off. Off is faster to play">Animations: ${settings.animations ? 'on' : 'off'}</button>
    </div>
    <div class="row">
      <button data-do="clearAsk" data-tip="Delete the saved game, records, statistics and settings stored in this browser">Clear all saved data</button>
    </div>
    ${isDebugUrl() ? debugSection() : ''}
    <small>Deal #${state.seed}${state.verifiedSolvable ? ' (verified solvable)' : ''}. Shortcuts: U undo, H hint, P pause, Space draw, N new.</small>
    ${store.unavailable ? '<p class="muted">Progress can’t be saved in this browser.</p>' : ''}`;
}

function leaderboard(app, mode) {
  const current = mode || modeKey(app.game.state.draw, app.game.state.scoring);
  const rows = app.records.leaderboard(current);
  const tabs = MODE_KEYS
    .map((key) => `<button class="${key === current ? 'on' : ''}" data-do="leaderboard" data-mode="${key}">${modeLabel(key)}</button>`)
    .join('');
  const table = rows.length
    ? `<table><tr><th>#<th>Name<th>Score<th>Time<th>Moves<th>Hints<th>Date</tr>${rows
        .map((r, i) => `<tr><td>${i + 1}<td>${escapeHtml(r.name)}<td>${formatScore(current, r.score)}<td>${formatTime(r.time)}<td>${r.moves}<td>${r.hints ?? '—'}<td>${new Date(r.date).toLocaleDateString()}`)
        .join('')}</table>`
    : '<p>No wins yet in this mode. Win a game to set your first record.</p>';
  return `<h2>Your records</h2><div class="row">${tabs}</div>${table}`;
}

function stats(app) {
  const s = app.records.stats;
  const rows = [
    ['Games played', s.played],
    ['Wins', s.wins],
    ['Win rate', s.played ? `${Math.round((s.wins / s.played) * 100)}%` : '—'],
    ['Current streak', s.streak],
    ['Best streak', s.maxStreak],
    ['Fastest win', s.fastestWin ? formatTime(s.fastestWin) : '—'],
    ['Hints used', s.hints],
    ['Hints per game', s.played ? (s.hints / s.played).toFixed(1) : '—'],
    ['Wins without hints', s.winsWithoutHints],
  ];
  return `<h2>Statistics</h2><table>${rows.map(([label, value]) => `<tr><td>${label}<td><b>${value}</b>`).join('')}</table>`;
}

function win(app) {
  const { state } = app.game;
  const mode = modeKey(state.draw, state.scoring);
  const unrecorded = !app.recording;
  const scoreText = state.scoring === 'none' || unrecorded ? '' : `Score ${formatScore(mode, state.finalScore)}. `;
  const hintsText = state.hints ? ` Hints used: ${state.hints}.` : '';
  let rankText;
  if (unrecorded) rankText = 'Debug mode: this result was not recorded.';
  else if (state.rank < 0) rankText = 'Not in your top 10 for this mode.';
  else if (state.rank === 0) rankText = `A new personal best for ${modeLabel(mode)}.`;
  else rankText = `Rank ${state.rank + 1} on your ${modeLabel(mode)} board.`;
  return `
    <h2>You win</h2>
    <p>${scoreText}${formatTime(state.seconds)} in ${state.moves} moves.${hintsText}</p>
    <p>${rankText}</p>
    <div class="row">
      <button data-do="new">New deal</button>
      <button data-do="leaderboard" data-mode="${mode}">Leaderboard</button>
    </div>`;
}

function clearData() {
  return `
    <h2>Clear all saved data?</h2>
    <p>This permanently deletes everything the game has stored in this browser: your saved game, leaderboards, statistics, hint counts and settings. It cannot be undone.</p>
    <div class="row"><button class="danger" data-do="clearAll">Yes, delete everything</button></div>`;
}

export const PANELS = { menu, leaderboard, stats, win, clearData };
