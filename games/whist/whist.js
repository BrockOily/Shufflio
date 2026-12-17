import { createDeck, SUITS, rankOf, suitOf, cardName } from '../../shared/cards/deck.js';
import { shuffle, randomSeed, mulberry32 } from '../../shared/core/rng.js';
import { createCardElement } from '../../shared/cards/card-element.js';
import { startBackground } from '../../shared/fx/background.js';

const SAVE_KEY = 'shufflio.wiezen.v2';
const $ = (selector) => document.querySelector(selector);
const PLAYER_NAMES = ['You · South', 'West · Bot', 'North · Bot', 'East · Bot'];
const CONTRACT_LEVEL = { ask: 1, solo5: 2, abondance9: 3, abondance10: 4, misery: 5, abondance11: 6, abondance12: 7, troel: 8, troela: 8, openMisery: 9, solo: 10, soloSlim: 11 };
const SUIT_ORDER = [0, 1, 2, 3];
let game = readSave();
let botTimer = null;
let resolveTimer = null;
let locked = false;
startBackground($('#background'));

function readSave() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!saved || !Array.isArray(saved.scores) || saved.scores.length !== 4 ||
      !Array.isArray(saved.hands) || saved.hands.length !== 4) return null;
    const played = [...saved.hands.flat(), ...(saved.trick || []).map((p) => p.id)];
    const won = (saved.tricks || [0, 0, 0, 0]).reduce((a, b) => a + b, 0);
    if (played.length !== 52 - won * 4 ||
      new Set(played).size !== played.length ||
      !played.every((id) => Number.isInteger(id) && id >= 0 && id < 52)) return null;
    if (saved.troelRevealed === undefined) {
      const lead = saved.contract?.leadCard;
      saved.troelRevealed = Number.isInteger(lead) && !saved.hands[saved.contract.partner]?.includes(lead);
    }
    if (saved.phase === 'announce' && saved.auction) {
      saved.phase = 'bidding';
      saved.auction.turn = (saved.dealer + 1) % 4;
      saved.auction.highest = saved.troelCall ? { ...saved.troelCall } : null;
      saved.auction.history ||= [];
      saved.auction.history.push(saved.troelCall
        ? playerName(saved.troelCall.bidder) + ' announces ' + (saved.troelCall.kind === 'troela' ? 'Troela' : 'Troel') + '.'
        : 'No Troel was announced.');
    }
    return saved;
  } catch { return null; }
}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(game)); } catch {} }
function rank(id) { return rankOf(id) === 0 ? 13 : rankOf(id); }
function playerName(player) { return PLAYER_NAMES[player]; }
function teamPlayers(contract) { return contract?.players || [contract?.bidder].filter(Number.isInteger); }
function isPartnered(contract) { return ['ask', 'troel', 'troela'].includes(contract?.kind); }
function teamTricks(players) { return players.reduce((total, p) => total + game.tricks[p], 0); }
function clearTimers() { clearTimeout(botTimer); clearTimeout(resolveTimer); botTimer = resolveTimer = null; }
function makeEmptyMatch() {
  return {
    scores: [0, 0, 0, 0], dealer: randomSeed() % 4, handNumber: 0, phase: 'menu',
    hands: [[], [], [], []], deckOrder: null, trump: null, trumpCard: null,
    tricks: [0, 0, 0, 0], trick: [], lastTrick: null, contract: null, troelCall: null, troelRevealed: false,
    auction: null, exchange: null, seed: randomSeed(), handPoints: null,
  };
}
function newMatch() {
  clearTimers();
  game = makeEmptyMatch();
  dealHand();
  hideMenu();
}
function dealHand() {
  clearTimers();
  game.handNumber++;
  game.seed = randomSeed();
  let deck;
  if (!game.deckOrder) {
    deck = shuffle(createDeck(), mulberry32(game.seed));
  } else {
    // Traditional Wiezen does not reshuffle between hands: the next dealer cuts the pack.
    const cut = 4 + (mulberry32(game.seed)() * 45 | 0);
    deck = [...game.deckOrder.slice(cut), ...game.deckOrder.slice(0, cut)];
  }
  game.deckOrder = [...deck];
  game.hands = [[], [], [], []];
  let at = 0;
  for (const packet of [4, 4, 5]) {
    for (let card = 0; card < packet; card++) {
      for (let offset = 1; offset <= 4; offset++) {
        const player = (game.dealer + offset) % 4;
        game.hands[player].push(deck[at++]);
      }
    }
  }
  game.trumpCard = deck[51];
  game.trump = suitOf(game.trumpCard);
  game.hands.forEach((hand) => hand.sort((a, b) => suitOf(a) - suitOf(b) || rank(b) - rank(a)));
  game.tricks = [0, 0, 0, 0];
  game.trick = [];
  game.lastTrick = null;
  game.contract = null;
  game.handPoints = null;
  game.troelCall = findTroel();
  game.auction = { turn: (game.dealer + 1) % 4, folded: [false, false, false, false], lastLevel: [-1, -1, -1, -1], highest: null, history: [] };
  game.auction.highest = game.troelCall ? { ...game.troelCall } : null;
  game.auction.history.push(game.troelCall
    ? playerName(game.troelCall.bidder) + ' announces ' + (game.troelCall.kind === 'troela' ? 'Troela' : 'Troel') + '.'
    : 'No Troel was announced.');
  game.phase = 'bidding';
  locked = false;
  persist();
  render();
  runAuction();
}
function findTroel() {
  const aceCounts = game.hands.map((hand) => hand.filter((id) => rankOf(id) === 0).length);
  const caller = aceCounts.findIndex((count) => count >= 3);
  if (caller < 0) return null;
  let partner, leadCard, trump;
  if (aceCounts[caller] === 3) {
    partner = game.hands.findIndex((hand) => hand.some((id) => rankOf(id) === 0 && !game.hands[caller].includes(id)));
    leadCard = game.hands[partner].find((id) => rankOf(id) === 0);
    trump = suitOf(leadCard);
    return { kind: 'troel', bidder: caller, partner, players: [caller, partner], level: CONTRACT_LEVEL.troel, target: 8, trump, leadCard };
  }
  const hearts = game.hands[caller].filter((id) => suitOf(id) === 1);
  const outsideHearts = Array.from({ length: 13 }, (_, r) => 13 + r).filter((id) => !hearts.includes(id));
  leadCard = outsideHearts.sort((a, b) => rank(b) - rank(a))[0];
  partner = game.hands.findIndex((hand) => hand.includes(leadCard));
  return { kind: 'troela', bidder: caller, partner, players: [caller, partner], level: CONTRACT_LEVEL.troela, target: 9, trump: 1, leadCard };
}
function nextHand() {
  if (game.phase !== 'handEnd') return;
  game.dealer = (game.dealer + 1) % 4;
  dealHand();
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
  $('#home-title').textContent = matchOver ? (game.scores[0] > Math.max(...game.scores.slice(1)) ? 'You Win' : 'The Bots Win') : rules ? 'How to Play' : 'Wiezen';
  $('#home-tagline').textContent = matchOver ? 'Match complete' : rules ? 'Belgian Whist · K-Q-J-A' : 'Belgian Wiezen · ask, partner, or play alone';
  $('#deal-reveal').replaceChildren();
  if (rules) {
    menu.innerHTML = `<div class="rules-copy">
      <h2>Deal and trump</h2><p>Four players receive 13 cards. The dealer gives packets of 4, 4, and 5. The final card dealt to the dealer is turned up as trump. The next dealer cuts the pack instead of reshuffling.</p>
      <h2>Auction</h2><p>Clockwise from the dealer's left, players may pass, ask for a partner in the turned suit, join an ask, or overcall with a higher contract. An ask needs 8 tricks together. If no one joins, the asker may go alone for 5 or pass the deal. A player with three or four aces must announce Troel/Troela before bidding.</p>
      <h2>Contracts</h2><p>Solo 5; Misery (no tricks, no trump); Abondance 9, 10, 11 or 12 in a chosen trump; Troel (8 together) / Troela (9 together); Open Misery; Solo (all 13, with or without trump); Solo Slim (all 13 in turned trump). Open Misery players expose their hands after trick one.</p>
      <h2>Dealer Misery exchange</h2><p>If the dealer is playing Misery, they may exchange the turned card for a card they request. A player also playing Misery may refuse; the dealer can then request another card or keep the turned card.</p>
      <h2>Trick play</h2><p>Follow suit when possible. If void, you may trump or discard. Highest trump wins; otherwise the highest card of the led suit wins. Open Misery hands are revealed after the first trick.</p>
      <h2>Point schedule</h2><div class="score-rules"><div><b>Ask + join, 8</b><span>2 each, +1 each per extra trick; 14 for all 13</span></div><div><b>Solo 5</b><span>2 per opponent, +1 per extra; 60 for all 13</span></div><div><b>Abondance 9 / 10 / 11 / 12</b><span>15 / 18 / 24 / 27 total</span></div><div><b>Misery / open Misery</b><span>21 / 42 total</span></div><div><b>Troel 8 / Troela 9</b><span>4 each, +2 per extra; all 13: 28 / 24</span></div><div><b>Solo / Solo Slim</b><span>75 / 90 total</span></div></div><p>Successful contract points are added; failed contracts subtract the corresponding value. The point transfers keep the four-player table at zero-sum.</p>
      <p class="muted">Card rank: A, K, Q, J, 10 down to 2.</p></div><button data-action="back">Back</button>`;
    return;
  }
  const actions = [];
  if (game.handNumber && game.phase !== 'matchEnd') actions.push('<button data-action="continue">Continue hand</button>');
  actions.push(`<button data-action="new">${matchOver ? 'Rematch' : 'New match'}</button>`);
  actions.push('<button data-action="rules">Rules</button>');
  actions.push('<a class="button" href="../../index.html">All games</a>');
  menu.innerHTML = actions.join('');
}
$('#home-menu').addEventListener('click', (event) => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'continue') {
    hideMenu();
    if (game.phase === 'announce') render();
    else if (game.phase === 'redeal') dealHand();
    else if (game.phase === 'askDecision') askDecision();
    else if (game.phase === 'exchange') runExchange();
    else if (game.phase === 'exchangeResponse') render();
    else if (game.phase === 'bidding') runAuction();
    else if (game.trick?.length === 4) { locked = false; clearTimers(); resolveTrick(); }
    else { render(); scheduleBot(); }
  } else if (action === 'new') newMatch();
  else if (action === 'rules') renderMenu(true);
  else if (action === 'back') renderMenu();
});
$('#menu-button').addEventListener('click', () => $('#home').hidden ? showMenu() : hideMenu());
$('#next-hand').addEventListener('click', nextHand);
function beginAuction() {
  game.auction.highest = game.troelCall ? { ...game.troelCall } : null;
  game.auction.turn = (game.dealer + 1) % 4;
  game.phase = 'bidding';
  game.auction.history.push(game.troelCall ? `${playerName(game.troelCall.bidder)} announces ${game.troelCall.kind === 'troela' ? 'Troela' : 'Troel'}.` : 'No Troel was announced.');
  persist();
  render();
  runAuction();
}
$('#auction').addEventListener('click', (event) => {
  const button = event.target.closest('[data-auction]');
  if (!button) return;
  if (button.dataset.auction === 'begin') beginAuction();
  else if (button.dataset.auction === 'ask-alone') {
    game.auction.highest = { kind: 'solo5', level: 2, bidder: game.auction.highest.bidder, players: [game.auction.highest.bidder], target: 5, trump: game.trump };
    game.auction.history.push(`${playerName(game.auction.highest.bidder)} goes alone for five.`);
    finishAuction();
  } else if (button.dataset.auction === 'ask-pass') dealHand();
  else if (button.dataset.auction === 'bid') performBid(Number(button.dataset.player), button.dataset.kind, Number(button.dataset.suit));
});
function runAuction() {
  clearTimeout(botTimer);
  if (game.phase !== 'bidding') return;
  const auction = game.auction;
  if (auction.turn === 0) { render(); return; }
  botTimer = setTimeout(() => performBid(auction.turn, chooseBotBid(auction.turn)), 700);
}
function getActions(player) {
  const { highest, folded, lastLevel } = game.auction;
  if (folded[player]) return [];
  const actions = [{ kind: 'pass', label: 'Pass', level: -1 }];
  const currentLevel = highest?.level ?? 0;
  const add = (kind, label, level, suit = null) => {
    const trumpPreference = highest?.kind === kind && highest.level === level &&
      highest.trump !== game.trump && suit === game.trump;
    if ((level > currentLevel || trumpPreference) && level > lastLevel[player]) actions.push({ kind, label, level, suit });
  };
  if (currentLevel < CONTRACT_LEVEL.ask && lastLevel[player] < CONTRACT_LEVEL.ask) {
    actions.push({ kind: 'ask', label: `Ask in ${SUITS[game.trump]} (8 together)`, level: 1 });
  }
  if (highest?.kind === 'ask' && highest.partner == null && highest.bidder !== player) {
    actions.push({ kind: 'join', label: `Join ${playerName(highest.bidder)} (8 together)`, level: highest.level });
  }
  if (highest?.kind === 'misery' && currentLevel === 5 && !highest.players.includes(player) && lastLevel[player] < 5) {
    actions.push({ kind: 'joinMisery', label: 'Join Misery', level: 5 });
  }
  if (highest?.kind === 'openMisery' && currentLevel === 9 && !highest.players.includes(player) && lastLevel[player] < 9) {
    actions.push({ kind: 'joinOpenMisery', label: 'Join Open Misery', level: 9 });
  }
  if (currentLevel < 5 && lastLevel[player] < 5) actions.push({ kind: 'misery', label: 'Misery (take no tricks)', level: 5 });
  if (currentLevel < 8) for (const [level, target] of [[3,9],[4,10],[6,11],[7,12]]) {
    if (level > lastLevel[player]) for (const suit of SUIT_ORDER) add(`abondance${target}`, `Abondance ${target} ${SUITS[suit]}`, level, suit);
  }
  if (currentLevel < 9 && lastLevel[player] < 9) actions.push({ kind: 'openMisery', label: 'Open Misery', level: 9 });
  if (currentLevel < 10 && lastLevel[player] < 10) actions.push({ kind: 'solo', label: 'Solo (all tricks)', level: 10 });
  if (currentLevel < 11 && lastLevel[player] < 11) actions.push({ kind: 'soloSlim', label: `Solo Slim (${SUITS[game.trump]})`, level: 11 });
  return actions;
}
function estimateTricks(hand, trump) {
  let total = 0;
  for (let suit = 0; suit < 4; suit++) {
    const ranks = hand.filter((id) => suitOf(id) === suit).map(rank).sort((a,b) => b-a);
    const trumpBonus = suit === trump ? Math.max(0, ranks.length - 2) * 0.55 : 0;
    total += trumpBonus;
    ranks.forEach((r, i) => { total += r === 13 ? 0.95 : r === 12 ? (i === 0 ? 0.65 : 0.42) : r === 11 ? (i < 2 ? 0.34 : 0.18) : r === 10 ? (i < 3 ? 0.16 : 0.06) : 0; });
  }
  return total;
}
function lowHandScore(hand) {
  let honors = 0;
  for (const id of hand) if (rank(id) >= 10) honors += rank(id) === 13 ? 1 : rank(id) === 12 ? 0.7 : 0.38;
  return honors;
}
function chooseBotBid(player) {
  const actions = getActions(player);
  const hand = game.hands[player];
  const high = game.auction.highest;
  if (high?.kind === 'ask' && high.partner == null && high.bidder !== player) {
    const trumpCount = hand.filter((id) => suitOf(id) === game.trump).length;
    const support = estimateTricks(hand, game.trump) + trumpCount * 0.28;
    if (support >= 5.1) return actions.find((a) => a.kind === 'join')?.kind || 'pass';
  }
  if ((high?.kind === 'misery' || high?.kind === 'openMisery') && !high.players.includes(player)) {
    if (lowHandScore(hand) < 1.05) return actions.find((a) => a.kind === (high.kind === 'misery' ? 'joinMisery' : 'joinOpenMisery'))?.kind || 'pass';
  }
  const candidates = actions.filter((a) => a.kind.startsWith('abondance')).sort((a,b) => b.level-a.level);
  const abundance = candidates.find((a) => estimateTricks(hand, a.suit) >= (a.level === 3 ? 8.6 : a.level === 4 ? 9.5 : a.level === 6 ? 10.2 : 11.1));
  if (abundance) return { ...abundance, player };
  const misery = actions.find((a) => a.kind === 'misery');
  if (misery && lowHandScore(hand) <= 0.7) return { ...misery, player };
  const open = actions.find((a) => a.kind === 'openMisery');
  if (open && lowHandScore(hand) <= 0.35 && hand.filter((id) => rank(id) > 8).length === 0) return { ...open, player };
  const solo = actions.find((a) => a.kind === 'solo');
  if (solo && estimateTricks(hand, SUIT_ORDER.reduce((best,s) => estimateTricks(hand,s)>estimateTricks(hand,best)?s:best,0)) >= 12.35) return { ...solo, player };
  const slim = actions.find((a) => a.kind === 'soloSlim');
  if (slim && estimateTricks(hand, game.trump) >= 12.2) return { ...slim, player };
  const ask = actions.find((a) => a.kind === 'ask');
  if (ask && estimateTricks(hand, game.trump) >= 6.35 && hand.filter((id) => suitOf(id) === game.trump).length >= 3) return { ...ask, player };
  return { kind: 'pass', player };
}
function performBid(player, action, suit = null) {
  if (game.phase !== 'bidding' || player !== game.auction.turn || game.auction.folded[player]) return;
  if (typeof action === 'object') { suit = action.suit; action = action.kind; }
  const auction = game.auction;
  const high = auction.highest;
  if (action === 'pass') {
    auction.folded[player] = true;
    auction.history.push(`${playerName(player)} passes.`);
  } else if (action === 'ask') {
    auction.highest = { kind: 'ask', level: 1, bidder: player, partner: null, players: [player], target: 8, trump: game.trump };
    auction.lastLevel[player] = 1;
    auction.history.push(`${playerName(player)} asks in ${SUITS[game.trump]} for a partner.`);
  } else if (action === 'join' && high?.kind === 'ask' && high.partner == null) {
    high.partner = player;
    high.players = [high.bidder, player];
    auction.lastLevel[player] = high.level;
    auction.history.push(`${playerName(player)} joins ${playerName(high.bidder)}.`);
  } else if (action === 'joinMisery' && high?.kind === 'misery') {
    high.players.push(player); auction.lastLevel[player] = high.level; auction.history.push(`${playerName(player)} joins Misery.`);
  } else if (action === 'joinOpenMisery' && high?.kind === 'openMisery') {
    high.players.push(player); auction.lastLevel[player] = high.level; auction.history.push(`${playerName(player)} joins Open Misery.`);
  } else {
    const target = action.startsWith('abondance') ? Number(action.replace('abondance','')) : ({
      misery: 0, openMisery: 0, solo: 13, soloSlim: 13,
    }[action] ?? 0);
    const level = CONTRACT_LEVEL[action];
    const trumpPreference = action.startsWith('abondance') && high?.kind === action &&
      high.level === level && high.trump !== game.trump && suit === game.trump;
    if (!level || (level <= (high?.level ?? 0) && !trumpPreference) || level <= auction.lastLevel[player]) { action = 'pass'; return performBid(player, 'pass'); }
    const contract = { kind: action, level, bidder: player, players: [player], target, trump: null };
    if (action.startsWith('abondance')) contract.trump = suit;
    if (action === 'solo') {
      // Bots choose their strongest trump; the human may also declare Solo without trump.
      contract.trump = suit === -1 ? null : suit ?? bestTrump(game.hands[player]);
    }
    if (action === 'soloSlim') contract.trump = game.trump;
    if (action === 'misery' || action === 'openMisery') contract.trump = null;
    auction.highest = contract;
    auction.lastLevel[player] = level;
    auction.history.push(`${playerName(player)} bids ${contractLabel(contract)}.`);
  }
  persist();
  afterBid(player);
}
function bestTrump(hand) {
  return SUIT_ORDER.reduce((best, suit) => estimateTricks(hand, suit) > estimateTricks(hand, best) ? suit : best, 0);
}
function contractLabel(contract) {
  if (contract.kind.startsWith('abondance')) return `Abondance ${contract.target} ${SUITS[contract.trump]}`;
  if (contract.kind === 'ask') return `Ask ${SUITS[contract.trump]}`;
  if (contract.kind === 'solo5') return 'Solo 5';
  if (contract.kind === 'misery') return 'Misery';
  if (contract.kind === 'openMisery') return 'Open Misery';
  if (contract.kind === 'soloSlim') return 'Solo Slim';
  if (contract.kind === 'solo') return contract.trump == null ? 'Solo without trump' : `Solo ${SUITS[contract.trump]}`;
  return contract.kind === 'troela' ? 'Troela' : 'Troel';
}
function afterBid(player) {
  const auction = game.auction;
  if (auction.highest?.kind === 'ask' && auction.highest.partner == null &&
      auction.folded.every((passed, p) => p === auction.highest.bidder || passed)) {
    game.phase = 'askDecision';
    persist(); render(); askDecision(); return;
  }
  if (!auction.highest && auction.folded.every(Boolean)) {
    game.phase = 'redeal';
    $('#status').textContent = 'Everyone passes. The cards are redealt.';
    persist(); render();
    setTimeout(() => dealHand(), 1300);
    return;
  }
  const involved = new Set(auction.highest?.players || []);
  const opponentsStillIn = [0,1,2,3].some((p) => !involved.has(p) && !auction.folded[p]);
  if (auction.highest && !opponentsStillIn) { finishAuction(); return; }
  auction.turn = nextActive(player);
  persist(); render(); runAuction();
}
function nextActive(player) {
  for (let step = 1; step <= 4; step++) {
    const p = (player + step) % 4;
    if (!game.auction.folded[p]) return p;
  }
  return player;
}
function askDecision() {
  const asker = game.auction.highest.bidder;
  if (asker === 0) { render(); return; }
  botTimer = setTimeout(() => {
    if (estimateTricks(game.hands[asker], game.trump) >= 4.65) {
      game.auction.highest = { ...game.auction.highest, kind: 'solo5', level: 2, target: 5, players: [asker] };
      game.auction.history.push(`${playerName(asker)} decides to go alone.`);
      finishAuction();
    } else {
      game.auction.history.push(`${playerName(asker)} passes the deal; cards are redealt.`);
      persist(); dealHand();
    }
  }, 900);
}
function finishAuction() {
  clearTimeout(botTimer);
  const c = game.auction.highest;
  if (!c) return dealHand();
  game.contract = { ...c, players: [...(c.players || [c.bidder])] };
  game.troelRevealed = false;
  if (c.kind === 'ask') game.contract.trump = game.trump;
  if (c.kind === 'solo5') game.contract.trump = game.trump;
  if (c.kind === 'soloSlim') game.contract.trump = game.trump;
  if (['abondance9','abondance10','abondance11','abondance12'].includes(c.kind)) game.contract.target = Number(c.kind.slice(-1)) || c.target;
  let leader = (game.dealer + 1) % 4;
  if (['abondance9','abondance10','abondance11','abondance12','solo','soloSlim'].includes(c.kind)) leader = c.bidder;
  if (c.kind === 'troel' || c.kind === 'troela') {
    game.contract.trump = c.trump;
    game.contract.leadCard = c.leadCard;
    leader = c.partner;
  }
  game.turn = leader;
  game.trick = [];
  game.lastTrick = null;
  game.troelCall = null;
  if (c.kind === 'misery' && c.players.includes(game.dealer)) {
    game.exchange = { used: [], message: '' };
    game.phase = 'exchange';
    persist(); render();
    if (game.dealer !== 0) runExchange();
    return;
  }
  game.exchange = null;
  game.phase = 'play';
  persist(); render();
  if (game.turn !== 0) scheduleBot();
}
function showMenuToggle() { $('#home').hidden ? showMenu() : hideMenu(); }
function finishExchange() {
  game.exchange = null;
  game.phase = 'play';
  persist(); render();
  if (game.turn !== 0) scheduleBot();
}
function requestExchangeCard(id) {
  if (game.phase !== 'exchange' || !Number.isInteger(id) || game.exchange.used.includes(id)) return;
  const holder = game.hands.findIndex((hand, p) => p !== game.dealer && hand.includes(id));
  if (holder < 0) {
    game.exchange.used.push(id);
    game.exchange.message = `No one has ${cardName(id)}. Ask for another card, or keep the turned card.`;
    persist(); render(); runExchange(); return;
  }
  const canRefuse = game.contract.players.includes(holder);
  if (canRefuse && holder === 0) {
    game.exchange.requestedCard = id;
    game.exchange.holder = holder;
    game.phase = 'exchangeResponse';
    persist(); render(); return;
  }
  if (canRefuse && rank(game.trumpCard) >= 11) {
    game.exchange.used.push(id);
    game.exchange.message = `${playerName(holder)} refuses ${cardName(id)}. Ask for another card, or keep the turned card.`;
    persist(); render(); runExchange(); return;
  }
  swapExchangeCard(holder, id);
}
function respondToExchange(choice) {
  if (game.phase !== 'exchangeResponse') return;
  const { holder, requestedCard } = game.exchange;
  if (choice === 'refuse') {
    game.exchange.used.push(requestedCard);
    game.exchange.message = `You refused ${cardName(requestedCard)}. The dealer may ask for another card or keep the turned card.`;
    game.phase = 'exchange';
    persist(); render(); runExchange();
  } else swapExchangeCard(holder, requestedCard);
}
function swapExchangeCard(holder, id) {
  const dealerHand = game.hands[game.dealer];
  const holderHand = game.hands[holder];
  const upcardIndex = dealerHand.indexOf(game.trumpCard);
  const requestedIndex = holderHand.indexOf(id);
  if (upcardIndex < 0 || requestedIndex < 0) {
    game.exchange.used.push(id);
    game.exchange.message = `That card cannot be exchanged. Ask for another card or keep the turned card.`;
    game.phase = 'exchange'; persist(); render(); runExchange(); return;
  }
  dealerHand[upcardIndex] = id;
  holderHand[requestedIndex] = game.trumpCard;
  [dealerHand, holderHand].forEach((hand) => hand.sort((a,b) => suitOf(a)-suitOf(b) || rank(b)-rank(a)));
  game.exchange.message = `Exchanged the turned card for ${cardName(id)}.`;
  finishExchange();
}
function runExchange() {
  clearTimeout(botTimer);
  if (game.phase !== 'exchange' || game.dealer === 0) { render(); return; }
  botTimer = setTimeout(() => {
    const candidates = game.hands.flatMap((hand,p) => p === game.dealer ? [] : hand.map((id) => ({ id, p })))
      .filter(({id}) => !game.exchange.used.includes(id))
      .sort((a,b) => rank(a.id)-rank(b.id));
    if (!candidates.length) return finishExchange();
    requestExchangeCard(candidates[0].id);
  }, 700);
}
function legalCards(player) {
  const hand = game.hands[player] || [];
  if (!game.trick.length) {
    if (game.contract?.leadCard !== undefined && game.turn === player) return hand.includes(game.contract.leadCard) ? [game.contract.leadCard] : hand;
    return [...hand];
  }
  const led = game.trick[0].suit;
  const following = hand.filter((id) => suitOf(id) === led);
  return following.length ? following : [...hand];
}
function trickStrength(play, led) {
  const trump = game.contract?.trump;
  if (trump !== null && trump !== undefined && play.suit === trump) return 200 + rank(play.id);
  if (play.suit === led) return 100 + rank(play.id);
  return 0;
}
function currentWinner(plays) {
  if (!plays?.length) return null;
  const led = plays[0].suit;
  return plays.reduce((best, play) => trickStrength(play, led) > trickStrength(best, led) ? play : best);
}
function playCard(player, id) {
  if (game.phase !== 'play' || locked || game.turn !== player || !legalCards(player).includes(id)) return;
  game.hands[player].splice(game.hands[player].indexOf(id), 1);
  if ((game.contract.kind === 'troel' || game.contract.kind === 'troela') && player === game.contract.partner && id === game.contract.leadCard) game.troelRevealed = true;
  game.lastTrick = null;
  game.trick.push({ player, id, suit: suitOf(id) });
  game.turn = (player + 1) % 4;
  persist(); render();
  if (game.trick.length === 4) {
    locked = true;
    resolveTimer = setTimeout(resolveTrick, 1000);
  } else scheduleBot();
}
function scheduleBot() {
  clearTimeout(botTimer);
  if (game.phase !== 'play' || game.turn === 0 || game.trick.length >= 4) return;
  botTimer = setTimeout(() => playCard(game.turn, chooseBotCard(game.turn)), 650);
}
function botPrefersCurrentWinner(player, winner) {
  const players = teamPlayers(game.contract);
  if (game.contract.kind === 'misery' || game.contract.kind === 'openMisery') {
    if (players.includes(player)) return winner !== player;
    return !players.includes(winner);
  }
  return players.includes(player) === players.includes(winner);
}
function cardCost(id) {
  const trumpPenalty = game.contract?.trump != null && suitOf(id) === game.contract.trump ? 4 : 0;
  return rank(id) + trumpPenalty;
}
function lowestCostCard(cards) {
  return [...cards].sort((a, b) => cardCost(a) - cardCost(b) || rank(a) - rank(b))[0];
}
function chooseBotCard(player) {
  const options = legalCards(player);
  const best = currentWinner(game.trick);
  const led = game.trick[0]?.suit;
  const declarers = teamPlayers(game.contract);
  const isMiseryDeclarer = ['misery', 'openMisery'].includes(game.contract.kind) && declarers.includes(player);

  if (!best) {
    if (isMiseryDeclarer) return lowestCostCard(options);
    const counts = [0, 0, 0, 0];
    game.hands[player].forEach((id) => counts[suitOf(id)]++);
    const suit = [...SUIT_ORDER].sort((a, b) => counts[b] - counts[a])[0];
    const leads = options.filter((id) => suitOf(id) === suit);
    return [...leads].sort((a, b) => rank(b) - rank(a))[0];
  }

  const safe = options.filter((id) => !cardBeats(id, best, led));
  if (botPrefersCurrentWinner(player, best.player)) {
    // Keep the current winner when it helps our side; spend the lowest card that does not overtake.
    return safe.length ? lowestCostCard(safe) : lowestCostCard(options);
  }
  const winners = options.filter((id) => cardBeats(id, best, led));
  // When the trick needs to change sides, use the cheapest card that can take it.
  return winners.length ? lowestCostCard(winners) : lowestCostCard(options);
}
function cardBeats(id, best, led) {
  return trickStrength({ id, suit: suitOf(id) }, led) > trickStrength(best, led);
}
function resolveTrick() {
  const winner = currentWinner(game.trick);
  game.tricks[winner.player]++;
  game.lastTrick = { cards: game.trick, winner: winner.player };
  game.turn = winner.player;
  game.trick = [];
  locked = false;
  const allDone = game.hands.every((hand) => hand.length === 0);
  if (allDone) {
    scoreHand();
    game.phase = 'handEnd';
  }
  persist(); render();
  if (game.phase === 'play' && game.turn !== 0) scheduleBot();
}
function scoreHand() {
  const c = game.contract;
  const players = teamPlayers(c);
  const target = c.target;
  const tricks = teamTricks(players);
  if (['misery','openMisery'].includes(c.kind)) {
    const before = [...game.scores];
    const unit = c.kind === 'misery' ? 7 : 14;
    for (const declarer of players) for (let other = 0; other < 4; other++) {
      if (other !== declarer) { const delta = game.tricks[declarer] === 0 ? unit : -unit; game.scores[declarer] += delta; game.scores[other] -= delta; }
    }
    game.handPoints = game.scores.map((value, p) => value - before[p]);
    return;
  }
  let made, unit;
  if (c.kind === 'ask') { made = tricks >= 8; unit = 2 + Math.max(0, tricks - 8); if (tricks === 13) unit = 7; }
  else if (c.kind === 'troel') { made = tricks >= 8; unit = 4 + Math.max(0, tricks - 8) * 2; }
  else if (c.kind === 'troela') { made = tricks >= 9; unit = 4 + Math.max(0, tricks - 9) * 2; }
  else if (c.kind === 'solo5') { made = tricks >= 5; unit = 2 + Math.max(0, tricks - 5); if (tricks === 13) unit = 20; }
  else if (c.kind.startsWith('abondance')) { made = tricks >= target; unit = ({9:5,10:6,11:8,12:9})[target]; }
  else if (c.kind === 'solo') { made = tricks === 13; unit = 25; }
  else if (c.kind === 'soloSlim') { made = tricks === 13; unit = 30; }
  else return;
  const before = [...game.scores];
  if (isPartnered(c)) {
    const side = players;
    const otherSide = [0,1,2,3].filter((p) => !side.includes(p));
    const delta = made ? unit : -unit;
    side.forEach((p) => game.scores[p] += delta);
    otherSide.forEach((p) => game.scores[p] -= delta);
  } else {
    const declarer = c.bidder;
    const delta = made ? unit : -unit;
    game.scores[declarer] += delta * 3;
    for (let p = 0; p < 4; p++) if (p !== declarer) game.scores[p] -= delta;
  }
  game.handPoints = game.scores.map((value, p) => value - before[p]);
}
function completeHand() {
  const winning = game.scores.indexOf(Math.max(...game.scores));
  game.phase = winning === 0 ? 'matchEnd' : 'handEnd';
}
function renderTrump() {
  const zone = $('#trump-reveal');
  zone.replaceChildren();
  const c = createCardElement(game.trumpCard ?? 0);
  c.classList.add('face-up');
  c.setAttribute('aria-label', `Turned card ${cardName(game.trumpCard ?? 0)}`);
  const caption = document.createElement('span');
  if (game.contract?.trump === null && game.contract) caption.textContent = `No trump · turned card ${cardName(game.trumpCard ?? 0)}`;
  else if ((game.contract?.kind === 'troel' || game.contract?.kind === 'troela') && !game.troelRevealed) caption.textContent = `${game.contract.kind === 'troela' ? 'Troela' : 'Troel'} · partner reveals trump with the called card`;
  else if (game.contract?.trump != null) caption.textContent = `${contractLabel(game.contract)} · Trump ${SUITS[game.contract.trump]}`;
  else if (game.troelCall) caption.textContent = game.troelCall.kind === 'troela' ? `Turned ${cardName(game.trumpCard ?? 0)} · Troela · hearts` : `Turned ${cardName(game.trumpCard ?? 0)} · Troel declared · trump revealed on the called ace`;
  else caption.textContent = `Trump card · ${cardName(game.trumpCard ?? 0)}`;
  zone.append(c, caption);
}
function renderAuction() {
  const panel = $('#auction');
  panel.replaceChildren();
  if (game.phase === 'announce') {
    const text = game.troelCall ? `${playerName(game.troelCall.bidder)} is required to announce ${game.troelCall.kind === 'troela' ? 'Troela' : 'Troel'} before bidding.` : 'Cards are dealt and trump is revealed. Bidding starts left of the dealer.';
    const info = document.createElement('p'); info.textContent = text; panel.append(info);
    const button = document.createElement('button');
    button.dataset.auction = 'begin';
    button.textContent = game.troelCall?.bidder === 0 ? 'Declare Troel and start bidding' : 'Start bidding';
    panel.append(button); return;
  }
  if (game.phase === 'exchange') {
    const panelText = document.createElement('p');
    panelText.textContent = game.exchange?.message || 'You are the dealer and you are playing Misery. You may exchange the turned card for a card you request.';
    panel.append(panelText);
    if (game.dealer === 0) {
      const grid = document.createElement('div'); grid.className = 'exchange-grid';
      for (let id = 0; id < 52; id++) {
        if (game.hands[0].includes(id) || game.exchange?.used.includes(id)) continue;
        const b = document.createElement('button'); b.dataset.auction = 'exchange-card'; b.dataset.card = String(id);
        b.textContent = cardName(id); b.title = `Ask for ${cardName(id)}`; grid.append(b);
      }
      panel.append(grid);
      const keep = document.createElement('button'); keep.dataset.auction = 'exchange-skip'; keep.textContent = 'Keep the turned card'; panel.append(keep);
    } else {
      const wait = document.createElement('p'); wait.className = 'muted'; wait.textContent = 'The dealer is deciding whether to exchange the turned card…'; panel.append(wait);
    }
    return;
  }
  if (game.phase === 'exchangeResponse') {
    const card = game.exchange.requestedCard;
    const message = document.createElement('p');
    message.textContent = `The dealer asks for ${cardName(card)}. You may refuse because you are also playing Misery.`;
    panel.append(message);
    const give = document.createElement('button'); give.dataset.auction = 'exchange-choice'; give.dataset.choice = 'give'; give.textContent = 'Give card';
    const refuse = document.createElement('button'); refuse.dataset.auction = 'exchange-choice'; refuse.dataset.choice = 'refuse'; refuse.textContent = 'Refuse';
    panel.append(give, refuse);
    return;
  }
  if (game.phase === 'askDecision') {
    const asker = game.auction.highest.bidder;
    const text = document.createElement('p');
    text.textContent = `${playerName(asker)} asked for a partner, but nobody joined.${asker === 0 ? ' Go alone for 5 tricks or pass the deal.' : ''}`;
    panel.append(text);
    if (asker === 0) {
      const alone = document.createElement('button'); alone.dataset.auction = 'ask-alone'; alone.textContent = 'Go alone · 5 tricks';
      const pass = document.createElement('button'); pass.dataset.auction = 'ask-pass'; pass.textContent = 'Pass the deal';
      panel.append(alone, pass);
    }
    return;
  }
  if (game.phase !== 'bidding') return;
  const high = game.auction.highest;
  const line = document.createElement('p');
  const highPlayers = high && (high.kind === 'troel' || high.kind === 'troela')
    ? `${playerName(high.bidder)} · partner reveals on lead`
    : high?.players.map(playerName).join(' + ');
  line.textContent = high ? `Highest bid: ${contractLabel(high)} · ${highPlayers}${high.kind === 'ask' && !high.partner ? ' · awaiting partner' : ''}` : 'No contract yet.';
  panel.append(line);
  const history = document.createElement('small'); history.className='bid-history'; history.textContent = game.auction.history.slice(-4).join('  ·  '); panel.append(history);
  if (game.auction.turn === 0) {
    const controls = document.createElement('div'); controls.className='bid-controls';
    getActions(0).forEach((item) => {
      if (item.kind === 'pass' || item.kind === 'ask' || item.kind === 'join' || item.kind === 'misery' ||
          item.kind === 'joinMisery' || item.kind === 'joinOpenMisery' || item.kind === 'openMisery' ||
          item.kind === 'soloSlim') {
        controls.append(button(item.label, item.kind, 0));
      } else if (item.kind === 'solo') {
        for (const suit of SUIT_ORDER) controls.append(button(`Solo all ${SUITS[suit]}`, item.kind, suit));
        controls.append(button('Solo all · No trump', item.kind, -1));
      } else if (item.kind.startsWith('abondance')) controls.append(button(item.label, item.kind, item.suit));
    });
    panel.append(controls);
  } else {
    const thinking = document.createElement('p'); thinking.className='muted'; thinking.textContent = `${playerName(game.auction.turn)} is deciding…`; panel.append(thinking);
  }
}
function button(label, kind, value) {
  const b=document.createElement('button'); b.textContent=label; b.dataset.auction='bid'; b.dataset.kind=kind;
  b.dataset.player='0'; b.dataset.suit=String(value ?? 0); return b;
}
function seatRole(player) {
  const c = game.contract;
  if (!c) return '';
  const players = teamPlayers(c);
  if (['misery', 'openMisery'].includes(c.kind)) return players.includes(player) ? (c.kind === 'openMisery' ? 'Open Misery' : 'Misery') : 'Defence';
  if (['troel', 'troela'].includes(c.kind) && !game.troelRevealed) {
    if (player === 0 && players.includes(0)) return 'Your team';
    return player === c.bidder ? 'Troel caller' : '';
  }
  const mySide = players.includes(0) ? players : [0, 1, 2, 3].filter((p) => !players.includes(p));
  return mySide.includes(player) ? 'Your team' : 'Opponents';
}
function addTeamSummary(zone, label, members, count, detail, tone) {
  const card = document.createElement('div'); card.className = 'team-summary-card'; card.dataset.tone = tone;
  const heading = document.createElement('span'); heading.className = 'team-summary-label'; heading.textContent = label;
  const names = document.createElement('strong'); names.className = 'team-summary-members'; names.textContent = members;
  const total = document.createElement('b'); total.className = 'team-summary-total'; total.textContent = count;
  const note = document.createElement('small'); note.className = 'team-summary-detail'; note.textContent = detail;
  card.append(heading, names, total, note); zone.append(card);
}
function renderTeamScore() {
  const zone = $('#team-score');
  zone.replaceChildren();
  const c = game.contract;
  if (!c) {
    const status = document.createElement('div'); status.className = 'team-summary-empty';
    status.textContent = game.auction?.highest?.kind === 'ask'
      ? `${playerName(game.auction.highest.bidder).split(' · ')[0]} is asking for a partner.`
      : 'Teams and trick totals appear after bidding.';
    zone.append(status); return;
  }
  const all = [0, 1, 2, 3];
  const players = teamPlayers(c);
  const names = (list) => list.map((p) => playerName(p).split(' · ')[0]).join(' + ') || '—';
  const total = (list) => list.reduce((sum, p) => sum + game.tricks[p], 0);
  if (['misery', 'openMisery'].includes(c.kind)) {
    const declarerStats = players.map((p) => `${playerName(p).split(' · ')[0]} · ${game.tricks[p]} tricks`).join(' · ');
    const defenders = all.filter((p) => !players.includes(p));
    if (players.includes(0)) {
      const others = all.filter((p) => p !== 0);
      addTeamSummary(zone, 'Your Misery', 'You', `${game.tricks[0]}`, 'Goal: take no tricks', 'you');
      addTeamSummary(zone, 'Other players', names(others), `${total(others)}`, 'tricks won by the other players', 'contract');
    } else {
      addTeamSummary(zone, 'Your team · defence', names(defenders), `${total(defenders)}`, 'Tricks won against Misery', 'you');
      addTeamSummary(zone, c.kind === 'openMisery' ? 'Open Misery' : 'Misery', declarerStats, `${total(players)}`, 'Each declarer must take no tricks', 'contract');
    }
    return;
  }
  const hiddenTroel = ['troel', 'troela'].includes(c.kind) && !game.troelRevealed;
  if (hiddenTroel) {
    const yourMembers = players.includes(0) ? 'You + partner' : 'You + teammate';
    const mySide = players.includes(0) ? players : all.filter((p) => !players.includes(p));
    addTeamSummary(zone, 'Your team', yourMembers, `${total(mySide)}`, `${total(mySide)} tricks won`, 'you');
    addTeamSummary(zone, 'Contract', contractLabel(c), `${total(players)} / ${c.target}`, 'Partner shown on the called card', 'contract');
    return;
  }
  const otherSide = all.filter((p) => !players.includes(p));
  const mySide = players.includes(0) ? players : otherSide;
  const opposition = all.filter((p) => !mySide.includes(p));
  addTeamSummary(zone, 'Your team', names(mySide), `${total(mySide)}`, 'tricks won', 'you');
  addTeamSummary(zone, 'Contract', contractLabel(c), `${total(players)} / ${c.target}`, 'tricks toward the target', 'contract');
  addTeamSummary(zone, 'Opponents', names(opposition), `${total(opposition)}`, 'tricks won', 'other');
}
function render() {
  $('#score').innerHTML = game.scores.map((value,p)=>`<span><strong>${playerName(p)}</strong> ${value>0?'+':''}${value}</span>`).join('<span class="score-separator">·</span>');
  renderTrump();
  renderTeamScore();
  for (let p=0;p<4;p++) {
    const seat=$(`#seat-${p}`);
    const count=game.hands[p]?.length ?? 0;
    const turns=(game.phase==='play' && game.turn===p) || (game.phase==='bidding' && game.auction.turn===p);
    const dealer=game.dealer===p;
    const role=seatRole(p);
    seat.replaceChildren();
    seat.dataset.side=role==='Your team' || role==='Your Misery' || role==='Your team · defence' ? 'you' : role==='Opponents' || role==='Defence' || role==='Misery' || role==='Open Misery' ? 'other' : 'neutral';
    const label=document.createElement('strong'); label.textContent=playerName(p); seat.append(label);
    const badges=document.createElement('div'); badges.className='team';
    if(dealer){const mark=document.createElement('span');mark.className='dealer-mark';mark.textContent='Dealer';badges.append(mark);}
    if(turns){const mark=document.createElement('span');mark.className='turn-mark';mark.textContent='To act';badges.append(mark);}
    if(role){const mark=document.createElement('span');mark.className='role-pill';mark.textContent=role;badges.append(mark);}
    const cards=document.createElement('span');cards.className='card-count';cards.textContent=`${count} cards`;badges.append(cards);
    seat.append(badges);
    const trickCount=game.tricks[p]||0;
    const captures=document.createElement('div');captures.className='capture-display';captures.setAttribute('aria-label',`${playerName(p)} has won ${trickCount} tricks`);
    const captureCount=document.createElement('span');captureCount.className='capture-count';captureCount.textContent=`${trickCount} ${trickCount===1?'trick':'tricks'}`;captures.append(captureCount);
    const piles=document.createElement('div');piles.className='capture-piles';
    for(let n=0;n<trickCount;n++){
      const pile=document.createElement('span');pile.className='trick-pile';pile.setAttribute('aria-label',`Captured trick ${n+1}`);
      for(let layer=0;layer<4;layer++){const cardBack=document.createElement('i');cardBack.className='stack-card';cardBack.dataset.layer=String(layer);pile.append(cardBack);}
      piles.append(pile);
    }
    captures.append(piles);seat.append(captures);
    if (p!==0) {
      const backs=document.createElement('div'); backs.className='backs';
      const expose=game.contract?.kind==='openMisery' && teamPlayers(game.contract).includes(p) && (game.tricks.reduce((a,b)=>a+b,0)>0 || game.lastTrick);
      for (const id of game.hands[p]) {
        if (expose) { const card=createCardElement(id); card.classList.add('face-up','mini-open'); backs.append(card); }
        else { const back=document.createElement('i'); back.className='back-card'; backs.append(back); }
      }
      seat.append(backs);
    }
  }
  const trick=$('#trick'); trick.replaceChildren();
  const visible=game.trick.length?game.trick:(game.lastTrick?.cards||[]);
  const winner=currentWinner(visible);
  for (const play of visible) {
    const cell=document.createElement('div'); cell.className='played'; cell.dataset.player=String(play.player);
    if (winner?.player===play.player) cell.classList.add('winning');
    const label=document.createElement('span'); label.className='play-label'; label.textContent=playerName(play.player).split(' · ')[0];
    const card=createCardElement(play.id); card.classList.add('face-up'); cell.append(label,card); trick.append(cell);
  }
  const hand=$('#hand'); hand.replaceChildren();
  for (const id of game.hands[0]||[]) {
    const card=createCardElement(id); card.classList.add('face-up'); card.tabIndex=0; card.setAttribute('role','button');
    const legal=game.phase==='play'&&game.turn===0&&legalCards(0).includes(id);
    card.setAttribute('aria-label',cardName(id)+(legal?'':' · not playable now'));
    if (game.phase==='play'&&!legal) card.classList.add('illegal');
    card.addEventListener('click',()=>playCard(0,id));
    card.addEventListener('keydown',(event)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();playCard(0,id);}});
    hand.append(card);
  }
  const status=$('#status');
  if (game.phase==='announce') status.textContent=game.troelCall? `${playerName(game.troelCall.bidder)} must announce ${game.troelCall.kind==='troela'?'Troela':'Troel'}.`:'All cards are dealt; inspect your hand and the turned trump card.';
  else if (game.phase==='bidding') status.textContent=game.auction.turn===0?'Your bid. Choose a contract or pass.':`${playerName(game.auction.turn)} is bidding.`;
  else if (game.phase==='exchange') status.textContent='The dealer may exchange the turned card before a dealer Misery.';
  else if (game.phase==='exchangeResponse') status.textContent='Choose whether to give the requested card.';
  else if (game.phase==='askDecision') status.textContent=`${playerName(game.auction.highest.bidder)} has no partner; choose Solo 5 or pass the deal.`;
  else if (game.phase==='play') status.textContent=game.turn===0?(game.trick.length?'Your turn. Follow suit when possible.':'Your lead.'):`${playerName(game.turn)} is playing…`;
  else if (game.phase==='handEnd') status.textContent=`Hand complete · ${contractLabel(game.contract)}. ${describeHandScore()}`;
  else if (game.phase==='matchEnd') status.textContent=game.scores[0]>=Math.max(...game.scores.slice(1))?'You win!':'Match complete.';
  else status.textContent='Everyone passed. Redealing…';
  renderAuction();
  $('#next-hand').hidden=game.phase!=='handEnd';
}
function describeHandScore() {
  const delta=game.handPoints||[0,0,0,0];
  return delta.map((n,p)=>n?`${playerName(p)} ${n>0?'+':''}${n}`:'').filter(Boolean).join(' · ') || 'No points.';
}
$('#menu-button').textContent='Menu';
if (!game) game=makeEmptyMatch();
render();
renderMenu();
