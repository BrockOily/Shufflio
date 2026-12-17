/**
 * Vector artwork for the court cards (J, Q, K), drawn as SVG so no image files are needed.
 * Each figure is a half-length portrait; the card shows it twice, the second rotated 180 degrees,
 * like a traditional playing card. To restyle a figure, edit its entry in FIGURES.
 * The robe uses `currentColor`, so it follows the card's suit colour.
 */

const SKIN = '#f3dcc0';
const LINE = '#5a4426';
const GOLD = '#c9a24a';
const DARK_GOLD = '#8a6a1f';
const CRIMSON = '#9b1c2c';

const head = (cx, cy, rx, ry) =>
  `<ellipse cx='${cx}' cy='${cy}' rx='${rx}' ry='${ry}' fill='${SKIN}' stroke='${LINE}' stroke-width='.6'/>`;

const hand = (x, y) =>
  `<circle cx='${x}' cy='${y}' r='2.4' fill='${SKIN}' stroke='${LINE}' stroke-width='.6'/>`;

const EYES_AND_NOSE =
  `<circle cx='19.3' cy='20' r='.8' fill='#2a2118'/><circle cx='24.7' cy='20' r='.8' fill='#2a2118'/>` +
  `<path d='M22 20.5v3.2h-1.2' fill='none' stroke='${LINE}' stroke-width='.5'/>`;

const ROBE =
  `<path d='M3 50 5 38Q9 33 17 31H27Q35 33 39 38L41 50Z' fill='currentColor' stroke='${DARK_GOLD}' stroke-width='.8'/>` +
  `<path d='M3.5 46H40.5' stroke='${GOLD}' stroke-width='1.6'/>`;

const suitMark = (suit, x) =>
  `<text x='${x}' y='13' font-size='7' text-anchor='middle' fill='currentColor'>${suit}</text>`;

const FIGURES = {
  K: (suit) => `
    ${ROBE}
    <path d='M15 31 22 44 29 31Z' fill='${GOLD}' stroke='${DARK_GOLD}' stroke-width='.6'/>
    ${head(22, 20, 7, 8.5)}
    <path d='M15 21Q15 34 22 36.5 29 34 29 21Q26 27 22 27 18 27 15 21Z' fill='#e9e2d0' stroke='${LINE}' stroke-width='.6'/>
    <path d='M17 24.5Q22 22.5 27 24.5 22 27 17 24.5Z' fill='#e9e2d0' stroke='${LINE}' stroke-width='.5'/>
    ${EYES_AND_NOSE}
    <path d='M14 13 13 4l5 4 4-6 4 6 5-4-1 9Z' fill='${GOLD}' stroke='${DARK_GOLD}' stroke-width='.7'/>
    <rect x='14' y='12' width='16' height='2.6' fill='#a8832f'/>
    <circle cx='22' cy='13.3' r='1' fill='${CRIMSON}'/>
    <rect x='6.2' y='5' width='1.6' height='31' fill='#e8e4d8' stroke='${DARK_GOLD}' stroke-width='.5'/>
    <rect x='3.5' y='36' width='7' height='1.8' fill='${GOLD}' stroke='${DARK_GOLD}' stroke-width='.4'/>
    ${hand(7, 42)}
    ${suitMark(suit, 37)}`,

  Q: (suit) => `
    <path d='M13 24Q11 8 22 8 33 8 31 24 32 34 28 36H16Q12 34 13 24Z' fill='#2f2218'/>
    ${ROBE}
    <path d='M14 31Q22 41 30 31Z' fill='${SKIN}'/>
    <path d='M14.5 32Q22 40 29.5 32' fill='none' stroke='#fffdf4' stroke-width='1.5' stroke-dasharray='1 1.5' stroke-linecap='round'/>
    ${head(22, 20, 6.5, 8)}
    <path d='M15.5 17Q22 9 28.5 17 22 13.5 15.5 17Z' fill='#2f2218'/>
    ${EYES_AND_NOSE}
    <path d='M20.2 25.3Q22 27 23.8 25.3' fill='none' stroke='${CRIMSON}' stroke-width='.9'/>
    <path d='M14.5 11 14 4l4 3.5L22 2.5 26 7.5 30 4l-.5 7Z' fill='${GOLD}' stroke='${DARK_GOLD}' stroke-width='.7'/>
    <circle cx='14' cy='3.6' r='1' fill='#fffdf4'/><circle cx='22' cy='2.5' r='1' fill='#fffdf4'/><circle cx='30' cy='3.6' r='1' fill='#fffdf4'/>
    <circle cx='22' cy='9' r='1.1' fill='${CRIMSON}'/>
    <path d='M37 50V28' stroke='${DARK_GOLD}' stroke-width='1'/>
    <circle cx='37' cy='26' r='3.3' fill='#fffdf4' stroke='${DARK_GOLD}' stroke-width='.6'/>
    <circle cx='37' cy='26' r='1.2' fill='${GOLD}'/>
    ${hand(37, 40)}
    ${suitMark(suit, 7)}`,

  J: (suit) => `
    <path d='M13.5 24Q12 10 22 10 32 10 30.5 24 31 31 28 32H16Q13 31 13.5 24Z' fill='#5a3b1c'/>
    ${ROBE}
    <path d='M5 42 36 33l2 4L7 47Z' fill='${GOLD}' stroke='${DARK_GOLD}' stroke-width='.5'/>
    ${head(22, 21, 6.5, 8)}
    <path d='M15.5 18Q22 10.5 28.5 18 22 14.5 15.5 18Z' fill='#5a3b1c'/>
    ${EYES_AND_NOSE}
    <path d='M20.3 26Q22 27.2 23.7 26' fill='none' stroke='${LINE}' stroke-width='.7'/>
    <path d='M13 15Q13 4 24 5 31.5 6 31 14Q22 10.5 13 15Z' fill='currentColor' stroke='${DARK_GOLD}' stroke-width='.7'/>
    <path d='M13 15Q22 10.5 31 14' fill='none' stroke='${GOLD}' stroke-width='1.4'/>
    <path d='M26 6Q35 0 40 8 33 5.5 26 9Z' fill='${GOLD}' stroke='${DARK_GOLD}' stroke-width='.5'/>
    <path d='M36 12V50' stroke='${DARK_GOLD}' stroke-width='1.2'/>
    <path d='M36 13Q43 15 41 22 38.5 20 36 21Z' fill='#e8e4d8' stroke='${DARK_GOLD}' stroke-width='.5'/>
    ${hand(36, 40)}
    ${suitMark(suit, 7)}`,
};

/** SVG markup for a court card's centre panel. `rankLabel` is 'J', 'Q' or 'K'. */
export function courtSvg(rankLabel, suit) {
  const half = FIGURES[rankLabel](suit);
  return (
    `<svg class='court' viewBox='0 0 44 100'>` +
    `<rect width='44' height='100' fill='#fbf5e4'/>` +
    `<path d='M0 50H44' stroke='${GOLD}' stroke-width='.6'/>` +
    half +
    `<g transform='rotate(180 22 50)'>${half}</g>` +
    `<rect x='.5' y='.5' width='43' height='99' fill='none' stroke='${GOLD}'/>` +
    `<rect x='2' y='2' width='40' height='96' fill='none' stroke='${GOLD}' stroke-opacity='.55' stroke-width='.5'/>` +
    `</svg>`
  );
}
