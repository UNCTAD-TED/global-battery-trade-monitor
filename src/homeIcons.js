// Homepage icon family: 48x48 line art, shown at 40px in white columns.
// Fixed literals only; no interpolation of caller input.

const OPEN =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="44" height="44" ' +
  'aria-hidden="true" focusable="false" fill="none" stroke="currentColor" ' +
  'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">';
const CLOSE = '</svg>';

const BG = 'style="fill:var(--unblue-bg)"';
const CYAN = 'style="stroke:var(--un-blue)"';
const CYAN_BG = 'style="stroke:var(--un-blue);fill:var(--unblue-bg)"';

const ICONS = Object.freeze({
  // Globe with meridian and parallels; the equator becomes an export arrow.
  trade:
    OPEN +
    `<circle cx="20" cy="24" r="14" ${BG}/>` +
    '<ellipse cx="20" cy="24" rx="6" ry="14"/>' +
    '<path d="M7.9 17H32.1M7.9 31H32.1"/>' +
    `<path ${CYAN} d="M12 24H43M38 19L43 24L38 29"/>` +
    CLOSE,

  // Report sheet with folded corner, heading rule and bar chart.
  basel:
    OPEN +
    `<path ${BG} d="M14 5H28L38 15V40a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z"/>` +
    '<path d="M28 5V12a3 3 0 0 0 3 3H38"/>' +
    '<path d="M16 11H22"/>' +
    `<path ${CYAN} d="M18 36V31M24 36V26M30 36V21"/>` +
    CLOSE,

  // Back page peeking behind a front page, with a pencil crossing the corner.
  drafts:
    OPEN +
    '<path d="M14 36H11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3H29a3 3 0 0 1 3 3V12"/>' +
    `<rect x="14" y="12" width="24" height="31" rx="3" ${BG}/>` +
    '<path d="M20 20H32M20 26H27M20 32H23"/>' +
    `<path ${BG} d="M25 40L27.6 32.6L38.6 21.6L43.4 26.4L32.4 37.4Z"/>` +
    `<path ${CYAN} d="M27.6 32.6L32.4 37.4M36.1 24.1L40.9 28.9"/>` +
    CLOSE,

  // Hexagonal ring with circle nodes, a double bond and a side group.
  pops:
    OPEN +
    '<path d="M24.03 15.75L33.12 21L33.12 31.5M30.09 36.75L21 42L11.91 36.75M8.88 31.5L8.88 21L17.97 15.75"/>' +
    `<path ${CYAN} d="M29.6 24V30"/>` +
    '<path d="M33.12 21L39.18 17.5"/>' +
    `<circle cx="21" cy="14" r="3.5" ${BG}/>` +
    `<circle cx="33.12" cy="35" r="3.5" ${BG}/>` +
    `<circle cx="8.88" cy="35" r="3.5" ${BG}/>` +
    `<circle cx="41.78" cy="16" r="3" ${CYAN_BG}/>` +
    CLOSE,
});

export function homeIcon(name) {
  return Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : '';
}
