# Shufflio

A hub of browser card games. Plain HTML, CSS and JavaScript (ES modules): no build step, no dependencies,
hostable on GitHub Pages. The first game is **Patience** (Klondike solitaire).

## Run it

Browsers block ES modules on `file://`, so serve the folder:

```
python3 -m http.server 8000      # or: npm start
```

then open http://localhost:8000. Run the tests with `npm test` (Node 18+, no installs needed).

## Host it on GitHub Pages

1. Push this folder to a GitHub repository (the `.nojekyll` file stays).
2. Settings, Pages, "Deploy from a branch", branch `main`, folder `/ (root)`.
3. The hub is at `https://<you>.github.io/<repo>/` and Patience at `/games/solitaire/`.

All links are relative, so it works from a repo sub-path.

## Structure

```
index.html, hub/            Landing page; hub/games.js is the game list
shared/                     Reusable by every game
  core/    utils, store (namespaced localStorage), rng (seeded shuffle), emitter
  cards/   deck (card = number 0-51), card-element, card-table (positions cards), court-art, cards.css
  ui/      theme.css, pointer-cards (drag / tap / double-tap), panel-host, actions, toast, tooltip
  fx/      background (drifting suits and sparkles), win-cascade (bouncing finish)
games/solitaire/            One folder per game
  rules.js moves.js deal.js        Klondike rules as pure functions (no DOM)
  solver.js hints.js autoplay.js   Search, smart hints, the Solve finish
  game.js                          State + undo + events
  records.js settings.js           Stats, leaderboards, preferences
  view.js input.js                 Drawing and pointer wiring
  panels.js app.js main.js         Dialogs, the controller, entry point
  config.js                        Every tunable number and label
tests/                      node --test: rules, solver, hints, game, records
```

Rule of thumb: **rules know nothing about the screen; the view knows nothing about the rules.**
`app.js` is the only file that connects them.

## Adding another card game

1. Create `games/<name>/` with an `index.html` that loads `shared/ui/theme.css` and `shared/cards/cards.css`.
2. Reuse the shared pieces: `deck.js` for cards, `CardTable` to place them, `CardPointerController` for
   drag/tap/double-tap (you only supply hooks: `locate`, `grabIds`, `pileAt`, `drop`, ...),
   `createStore('shufflio.<name>.')` for saving, `PanelHost`, `createActions`, `playWinCascade`.
3. Write the game's rules as pure functions, a view that calls `table.place(id, x, y, z, faceUp)`,
   and a small controller. `games/solitaire/` is the worked example.
4. Add an entry to `hub/games.js`.

## Debug mode

Add `#debug` to the Patience address. A red banner shows, nothing is saved or counted, and the Menu gains
tools: jump to a staged endgame, solve it, instant win, replay the finish animation.

## Notes

- Saved data is namespaced per game (`shufflio.solitaire.*`) and lives only in the player's browser.
- Saves from the earlier single-file version of Patience are not read by this version.
