/**
 * Win animation: the given cards burst off their piles, fall, bounce on the floor and settle,
 * spread along the bottom of the board. Works for any game; pass the ids to launch.
 * Tune the feel in PHYSICS.
 */
const PHYSICS = {
  launchIntervalMs: 24, // delay between cards leaving the pile
  gravity: 0.55, // per frame, scaled to board height
  bounce: 0.55, // vertical energy kept on each bounce
  sideDamping: 0.9, // sideways energy kept on each bounce
  spinDamping: 0.6,
  restSpeed: 2.2, // below this vertical speed a card stops
  stackStep: 0.03, // how much each landed card raises the floor (fraction of card height)
};

/**
 * @param table        CardTable (provides cards, positions, sizes, board)
 * @param cardIds      ids to launch, in launch order
 * @param isCancelled  returns true to stop (e.g. a new game started)
 */
export function playWinCascade({ table, cardIds, isCancelled }) {
  const { width: boardW } = table.size;
  const { size: board, card } = table;
  const scale = board.height / 700;
  const gravity = PHYSICS.gravity * scale;

  // The floor rises where cards have landed, so overlapping cards stack instead of sinking through.
  const bucketWidth = Math.max(8, card.width / 3);
  const stackHeights = new Array(Math.ceil(boardW / bucketWidth) + 8).fill(0);
  const bucketOf = (x) => Math.floor((x + card.width / 2) / bucketWidth);
  const floorAt = (x) => {
    const bucket = bucketOf(x);
    let raised = 0;
    for (let j = -2; j <= 2; j++) raised = Math.max(raised, stackHeights[bucket + j] || 0);
    return board.height - card.height - raised;
  };
  const stackCard = (x) => {
    const bucket = bucketOf(x);
    for (let j = -2; j <= 2; j++) {
      stackHeights[bucket + j] = (stackHeights[bucket + j] || 0) + card.height * PHYSICS.stackStep * (1 - Math.abs(j) * 0.3);
    }
  };

  const flying = [];
  let launched = 0;
  let landed = 0;
  let lastTime = performance.now();
  const startTime = lastTime;

  function launch(id) {
    const clone = table.cards[id].cloneNode(true);
    clone.className = 'card face-up fx';
    clone.style.cssText = `transition:none;z-index:${500 + launched}`;
    table.board.appendChild(clone);
    table.cards[id].style.visibility = 'hidden';

    // Pick a landing spot across the whole floor, then aim the launch speed at it.
    const { x, y } = table.positionOf(id);
    const vy = -(3 + Math.random() * 9) * scale;
    const fallFrames = (-vy + Math.sqrt(vy * vy + 2 * gravity * (board.height - card.height - y))) / gravity;
    const landingX = Math.random() * (boardW - card.width);
    flying.push({
      element: clone, x, y, vx: (landingX - x) / fallFrames, vy,
      angle: 0, spin: (Math.random() - 0.5) * 14, resting: false, hasLanded: false,
    });
  }

  function step(time) {
    if (isCancelled()) return;
    const frames = Math.min((time - lastTime) / 16.67, 3);
    lastTime = time;

    while (launched < cardIds.length && time - startTime > launched * PHYSICS.launchIntervalMs) {
      launch(cardIds[launched++]);
    }

    let busy = launched < cardIds.length;
    for (const piece of flying) {
      if (piece.resting) continue;
      busy = true;
      piece.vy += gravity * frames;
      piece.x += piece.vx * frames;
      piece.y += piece.vy * frames;
      piece.angle += piece.spin * frames;

      if (piece.x < 0) { piece.x = 0; piece.vx *= -0.6; }
      if (piece.x > boardW - card.width) { piece.x = boardW - card.width; piece.vx *= -0.6; }

      const floor = floorAt(piece.x);
      if (piece.y >= floor) {
        piece.y = floor;
        if (!piece.hasLanded) {
          piece.hasLanded = true;
          piece.element.style.zIndex = String(700 + landed++);
        }
        if (Math.abs(piece.vy) < PHYSICS.restSpeed * scale) {
          piece.resting = true;
          piece.vx = 0;
          piece.spin = 0;
          stackCard(piece.x);
        } else {
          piece.vy *= -PHYSICS.bounce;
          piece.vx *= PHYSICS.sideDamping;
          piece.spin *= PHYSICS.spinDamping;
        }
      }
      piece.element.style.transform = `translate3d(${piece.x}px, ${piece.y}px, 0) rotate(${piece.angle}deg)`;
    }
    if (busy) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
