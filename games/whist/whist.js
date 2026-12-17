import { createDeck, SUITS, rankOf, suitOf, cardName } from '../../shared/cards/deck.js';
import { shuffle, randomSeed, mulberry32 } from '../../shared/core/rng.js';
import { createCardElement } from '../../shared/cards/card-element.js';
import { startBackground } from '../../shared/fx/background.js';

const SAVE_KEY = 'shufflio.whist.v1';
const TARGET = 7;
const BOT_NAMES = ['Bot A', 'Bot B', 'Bot C'];
const $ = (selector) => document.querySelector(selector);
let game = readSave();
let botTimer = null;
let resolveTimer = null;
let locked = false;
startBackground($('#background'));

function readSave() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!saved || !Array.isArray(saved.match) || saved.match.length !== 2 ||
      !Array.isArray(saved.hands) || saved.hands.length !== 4) return null;
    const ids = [...saved.hands.flat(), ...(saved.trick || []).map((p) => p.id)];
    const completedTricks = (saved.tricks || [0, 0]).reduce((sum, n) => sum + n, 0);
    if (ids.length !== 52 - completedTricks * 4 || new Set(ids).size !== ids.length ||
      !ids.every((id) => Number.isInteger(id) && id >= 0 && id < 52)) return null;
    if (!Number.isInteger(saved.partnerBot)) {
      saved.partnerBot = 0;
      saved.seatBots = [null, 1, 0, 2];
    }
    return saved;
  } catch { return null; }
}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(game)); } catch {} }
function team(player) { return player % 2; }
function rank(id) { return rankOf(id) === 0 ? 13 : rankOf(id); }
function playerName(player) {
  if (player === 0) return 'You · South';
  const fallback = [null, 1, 0, 2][player];
  const bot = game.seatBots?.[player] ?? fallback;
  const seat = ['', 'West', 'North', 'East'][player];
  return `${BOT_NAMES[bot]} · ${seat}${player === 2 ? ' · Partner' : ' · Bot'}`;
}
function clearTimers() { clearTimeout(botTimer); clearTimeout(resolveTimer); botTimer = resolveTimer = null; }
function newMatch() {
  clearTimers();
  game = { match: [0, 0], dealer: randomSeed() % 4, handNumber: 0, phase: 'menu', hands: [[], [], [], []], partnerBot: null, seatBots: [null, 0, 1, 2], trump: 0, trumpCard: null, turn: 0, leader: 0, trick: [], tricks: [0, 0], lastTrick: null, seed: randomSeed() };
  dealHand();
}
function dealHand() {
  clearTimers();
  game.handNumber++;
  game.seed = randomSeed();
  const deck = shuffle(createDeck(), mulberry32(game.seed));
  game.hands = [[], [], [], []];
  for (let i = 0; i < deck.length; i++) game.hands[(game.dealer + 1 + i) % 4].push(deck[i]);
  // Reveal the dealer's final card: its suit is trump for this hand.
  game.trumpCard = game.hands[game.dealer][12];
  game.trump = suitOf(game.trumpCard);
  game.hands.forEach((hand) => hand.sort((a, b) => suitOf(a) - suitOf(b) || rank(b) - rank(a)));
  game.tricks = [0, 0];
  game.trick = [];
  game.lastTrick = null;
  game.leader = (game.dealer + 1) % 4;
  game.turn = game.leader;
  game.phase = 'setup';
  locked = false;
  persist();
  render();
  showMenu();
}
function nextHand() {
  if (game.phase !== 'handEnd') return;
  game.dealer = (game.dealer + 1) % 4;
  dealHand();
}
function nextMatch() { newMatch(); }
function choosePartner(bot) {
  if (game.phase !== 'setup' || !Number.isInteger(bot) || bot < 0 || bot > 2) return;
  const opponents = [0, 1, 2].filter((id) => id !== bot);
  game.partnerBot = bot;
  game.seatBots = [null, opponents[0], bot, opponents[1]];
  game.phase = 'play';
  persist();
  hideMenu();
  render();
  scheduleBot();
}
function beginHand() {
  if (game.phase !== 'setup' || !Number.isInteger(game.partnerBot)) return;
  game.phase = 'play';
  persist();
  hideMenu();
  render();
  scheduleBot();
}
function hideMenu() { $('#home').hidden = true; document.body.classList.remove('home-open'); }
function showMenu() {
  clearTimers();
  $('#home').hidden = false;
  document.body.classList.add('home-open');
  renderMenu();
}
function renderMenu(rules = false) {
  const menu = $('#home-menu');
  const matchOver = game.phase === 'matchEnd';
  const choosing = game.phase === 'setup';
  $('#home-title').textContent = matchOver ? (game.match[0] >= TARGET ? 'You Win' : 'The Bots Win') : rules ? 'How to Play' : choosing ? 'Trump Revealed' : 'Whist';
  $('#home-tagline').textContent = matchOver ? `Final score · ${game.match[0]}–${game.match[1]}` : rules ? 'Classic partnership Whist' : choosing ? 'Trump sets the suit. Choose your partner.' : 'Classic partnership Whist · first to 7';
  const reveal = $('#deal-reveal');
  reveal.replaceChildren();
  if (choosing) {
    const card = createCardElement(game.trumpCard);
    card.classList.add('face-up');
    const cardWrap = document.createElement('div');
    cardWrap.className = 'revealed-card';
    const caption = document.createElement('span');
    caption.textContent = `Trump · ${SUITS[game.trump]}`;
    cardWrap.append(card, caption);
    reveal.append(cardWrap);
  }
  if (rules) {
    reveal.replaceChildren();
    menu.innerHTML = `<div class="rules-copy">
      <h2>Deal and teams</h2><p>Four players use a standard 52-card deck, 13 cards each. At match start, choose one of the three bots as your partner; they sit opposite you, and the other two bots form the opposing partnership. The dealer's final card sets trump each hand, and the player to the dealer's left leads.</p>
      <h2>Trump and play</h2><p>Play clockwise, one card each. Follow the suit led whenever possible; if you cannot follow suit, play any card. The highest trump wins, or if no trump was played, the highest card of the suit led wins. The trick winner leads next.</p>
      <h2>Score the match</h2><p>There are 13 tricks per hand. The first six tricks are the book and score nothing. Each trick beyond six earns one point for its team. First team to 7 points wins. Dealers rotate clockwise. Honors are not scored.</p>
      <p class="muted">Rank within each suit: A, K, Q, J, 10 down to 2.</p></div>
      <button data-action="back">Back</button>`;
    return;
  }
  if (choosing) {
    if (Number.isInteger(game.partnerBot)) {
      menu.innerHTML = `<p class="partner-picked">${BOT_NAMES[game.partnerBot]} will play North as your partner.<br>The other two bots are your opponents.</p><button data-action="start-hand">Begin hand</button>`;
    } else {
      menu.innerHTML = `<p class="partner-picked">Choose one bot to play as your partner. Your partner will sit opposite you.</p>${BOT_NAMES.map((name, bot) => `<button data-action="partner" data-bot="${bot}">Choose ${name}</button>`).join('')}`;
    }
    return;
  }
  reveal.replaceChildren();
  const continueLabel = game.phase === 'menu' && game.handNumber ? 'Continue hand' : 'Continue';
  const actions = [];
  if (game.handNumber && game.phase !== 'matchEnd') actions.push(`<button data-action="continue">${continueLabel}</button>`);
  actions.push(`<button data-action="new">${matchOver ? 'Rematch' : 'New match'}</button>`);
  actions.push('<button data-action="rules">Rules</button>');
  actions.push('<a class="button" href="../../index.html">All games</a>');
  menu.innerHTML = actions.join('');
}
$('#home-menu').addEventListener('click', (event) => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'continue') { hideMenu(); if (game.trick.length === 4) { locked = false; clearTimers(); resolveTrick(); } else { render(); scheduleBot(); } }
  else if (action === 'partner') choosePartner(Number(event.target.closest('[data-action="partner"]')?.dataset.bot));
  else if (action === 'start-hand') beginHand();
  else if (action === 'new') nextMatch();
  else if (action === 'rules') renderMenu(true);
  else if (action === 'back') renderMenu();
});
$('#menu-button').addEventListener('click', () => $('#home').hidden ? showMenu() : hideMenu());
$('#next-hand').addEventListener('click', nextHand);
$('#home').addEventListener('click', (event) => { if (event.target === $('#home')) return; });
function currentWinner(plays) {
  if (!plays.length) return null;
  const leadSuit = plays[0].suit;
  return plays.reduce((best, play) => {
    const s = play.suit, bs = best.suit;
    if (s === game.trump && bs !== game.trump) return play;
    if (s === bs && rank(play.id) > rank(best.id)) return play;
    return best;
  });
}
function legalCards(player) {
  const hand = game.hands[player];
  if (!game.trick.length) return [...hand];
  const led = game.trick[0].suit;
  const following = hand.filter((id) => suitOf(id) === led);
  return following.length ? following : [...hand];
}
function beats(play, best, led) {
  if (play.suit === game.trump && best.suit !== game.trump) return true;
  return play.suit === best.suit && rank(play.id) > rank(best.id);
}
function chooseBotCard(player) {
  const options = legalCards(player);
  const led = game.trick[0]?.suit;
  const winner = currentWinner(game.trick);
  const cheapest = (cards) => [...cards].sort((a, b) => rank(a) - rank(b))[0];
  if (!winner) {
    // Lead from a long suit; start with its highest card to press the advantage.
    const counts = [0, 0, 0, 0];
    game.hands[player].forEach((id) => counts[suitOf(id)]++);
    const suit = [...new Set(options.map(suitOf))].sort((a, b) => counts[b] - counts[a] || (a === game.trump) - (b === game.trump))[0];
    return [...options.filter((id) => suitOf(id) === suit)].sort((a, b) => rank(b) - rank(a))[0];
  }
  const winningOptions = options.filter((id) => beats({ id, suit: suitOf(id) }, winner, led));
  if (team(winner.player) === team(player)) return cheapest(options.filter((id) => !winningOptions.includes(id)).length ? options.filter((id) => !winningOptions.includes(id)) : options);
  return winningOptions.length ? cheapest(winningOptions) : cheapest(options);
}
function playCard(player, id) {
  if (locked || game.phase !== 'play' || player !== game.turn || !legalCards(player).includes(id)) return;
  const index = game.hands[player].indexOf(id);
  game.hands[player].splice(index, 1);
  game.lastTrick = null;
  game.trick.push({ player, id, suit: suitOf(id) });
  game.turn = (game.turn + 1) % 4;
  persist();
  render();
  if (game.trick.length === 4) {
    locked = true;
    const handNo = game.handNumber;
    resolveTimer = setTimeout(() => { if (game.handNumber === handNo) resolveTrick(); }, 950);
  } else scheduleBot();
}
function scheduleBot() {
  clearTimeout(botTimer);
  if (game.phase !== 'play' || game.turn === 0 || game.trick.length >= 4) return;
  botTimer = setTimeout(() => playCard(game.turn, chooseBotCard(game.turn)), 650);
}
function resolveTrick() {
  const winner = currentWinner(game.trick);
  game.tricks[team(winner.player)]++;
  game.lastTrick = { cards: game.trick, winner: winner.player };
  game.leader = winner.player;
  game.turn = winner.player;
  game.trick = [];
  locked = false;
  const completed = game.hands.every((hand) => hand.length === 0);
  if (completed) {
    const points = [Math.max(0, game.tricks[0] - 6), Math.max(0, game.tricks[1] - 6)];
    game.match[0] += points[0];
    game.match[1] += points[1];
    game.handPoints = points;
    game.phase = Math.max(...game.match) >= TARGET ? 'matchEnd' : 'handEnd';
  }
  persist();
  render();
  if (game.phase === 'play') scheduleBot();
  if (game.phase === 'matchEnd') showMenu();
}
function render() {
  $('#score').innerHTML = `<span><strong>You + North</strong> ${game.match[0]}</span><span class="score-separator">·</span><span><strong>West + East</strong> ${game.match[1]}</span><span class="muted">Hand tricks ${game.tricks[0]}–${game.tricks[1]}</span><span class="muted">First to ${TARGET} · Hand ${Math.max(1, game.handNumber)}</span><span class="muted">Trump ${SUITS[game.trump]}</span>`;
  for (let p = 0; p < 4; p++) {
    const seat = $(`#seat-${p}`);
    const turnLabel = game.phase === 'play' && game.turn === p ? '<span class="turn-mark"> · Playing</span>' : '';
    const dealerLabel = game.dealer === p ? '<span class="dealer-mark"> · Dealer</span>' : '';
    const count = game.hands[p].length;
    const cards = p === 0 ? '' : `<div class="backs" aria-label="${count} cards remaining">${Array.from({ length: count }, () => '<i class="back-card"></i>').join('')}</div>`;
    seat.innerHTML = `<strong>${playerName(p)}</strong>${turnLabel}${dealerLabel}<div class="team">${p % 2 === 0 ? 'Your team' : 'Opponents'} · ${count} cards</div>${cards}`;
  }
  const trick = $('#trick');
  trick.replaceChildren();
  const visibleTrick = game.trick.length ? game.trick : (game.lastTrick?.cards || []);
  const trickWinner = currentWinner(visibleTrick);
  for (const played of visibleTrick) {
      const p = played.player;
      const cell = document.createElement('div');
      cell.className = 'played';
      cell.dataset.player = String(p);
      if (trickWinner?.player === p) cell.classList.add('winning');
      const label = document.createElement('span');
      label.className = 'play-label';
      label.textContent = playerName(p).split(' · ')[0];
      const card = createCardElement(played.id);
      card.classList.add('face-up');
      cell.append(label, card);
    }
    trick.append(cell);
  }
  const hand = $('#hand');
  hand.replaceChildren();
  const options = new Set(game.phase === 'play' && game.turn === 0 ? legalCards(0) : []);
  for (const id of game.hands[0]) {
    const card = createCardElement(id);
    card.classList.add('face-up');
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', cardName(id) + (options.has(id) ? '' : ', must follow suit'));
    if (!options.has(id)) card.classList.add('illegal');
    card.addEventListener('click', () => playCard(0, id));
    card.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); playCard(0, id); } });
    hand.append(card);
  }
  const status = $('#status');
  if (game.phase === 'handEnd') status.textContent = `Hand ${game.handNumber}: ${game.tricks[0]}–${game.tricks[1]} tricks. ${game.handPoints[0] ? 'Your team scores ' + game.handPoints[0] + '.' : game.handPoints[1] ? 'The opponents score ' + game.handPoints[1] + '.' : 'No points this hand.'} Dealer passes clockwise.`;
  else if (game.phase === 'matchEnd') status.textContent = game.match[0] >= TARGET ? 'You and North win the match!' : 'West and East win the match.';
  else if (game.phase === 'setup') status.textContent = 'Trump is revealed. Choose your partner to begin.';
  else if (game.phase === 'play' && game.turn === 0) status.textContent = game.trick.length ? 'Your turn. Follow suit if you can.' : 'Your lead. Choose a card.';
  else if (game.phase === 'play') status.textContent = 'Bots are playing… Follow suit when it is your turn.';
  else status.textContent = 'Start a match to play.';
  $('#next-hand').hidden = game.phase !== 'handEnd';
  $('#next-hand').textContent = 'Next hand';
}
$('#menu-button').textContent = 'Menu';
if (!game) {
  game = { match: [0,0], dealer: 0, handNumber: 0, phase: 'menu', hands: [[],[],[],[]], trump: 0, turn: 0, leader: 0, trick: [], tricks: [0,0], lastTrick: null, seed: 0 };
}
render();
renderMenu();
