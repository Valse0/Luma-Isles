import type { PlaceableType } from '../core';

const wrap = (body: string): string =>
  `<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">${body}</svg>`;

const LINE = 'stroke="#2e3b66" stroke-width="9" stroke-linecap="butt" fill="none"';
const CORE = 'stroke="#6af2ff" stroke-width="3.4" stroke-linecap="butt" fill="none"';

/** Icons are drawn at rotation 0 (same ports as the pieces) and turned with CSS. */
export const PIECE_ICON: Record<PlaceableType, string> = {
  cable_straight: wrap(`<path d="M0 24H48" ${LINE}/><path d="M0 24H48" ${CORE}/>`),
  cable_corner: wrap(`<path d="M24 0V24H48" ${LINE}/><path d="M24 0V24H48" ${CORE}/>`),
  cable_t: wrap(`<path d="M0 24H48M24 24V48" ${LINE}/><path d="M0 24H48M24 24V48" ${CORE}/>`),
  battery: wrap(
    `<path d="M0 24H9" ${LINE}/><path d="M0 24H9" ${CORE}/>
     <rect x="10" y="12" width="26" height="24" rx="6" fill="#dff7ee" stroke="#2e3b66" stroke-width="3"/>
     <rect x="14" y="17" width="12" height="14" rx="3" fill="#86f5a6"/>
     <rect x="36" y="19" width="5" height="10" rx="2" fill="#ffd166" stroke="#2e3b66" stroke-width="2"/>`,
  ),
  distributor: wrap(
    `<path d="M0 24H12M24 0V12M36 24H48M24 36V48" ${LINE}/><path d="M0 24H12M24 0V12M36 24H48M24 36V48" ${CORE}/>
     <path d="M24 9 37 16.5V31.5L24 39 11 31.5V16.5Z" fill="#9d7fe0" stroke="#2e3b66" stroke-width="3" stroke-linejoin="round"/>
     <circle cx="24" cy="24" r="4.5" fill="#fff"/>`,
  ),
};

export const ICON = {
  back: wrap(`<path d="M30 10 16 24l14 14" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`),
  rotate: wrap(
    `<path d="M36 17A14 14 0 1 0 38 27" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" fill="none"/><path d="M38 8v10H28" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  ),
  erase: wrap(
    `<path d="M10 28 26 12l12 12-12 12H16Z" stroke="currentColor" stroke-width="4" stroke-linejoin="round" fill="none"/><path d="M18 20l12 12M24 40h16" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>`,
  ),
  reset: wrap(
    `<path d="M10 24a14 14 0 1 1 4 10" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" fill="none"/><path d="M8 38V27h11" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  ),
  moon: wrap(`<path d="M32 8a17 17 0 1 0 8 25A14 14 0 0 1 32 8Z" fill="currentColor"/><circle cx="36" cy="12" r="2.2" fill="currentColor"/><circle cx="42" cy="20" r="1.5" fill="currentColor"/>`),
  sound: wrap(`<path d="M8 19h8l10-8v26l-10-8H8Z" fill="currentColor"/><path d="M32 17a10 10 0 0 1 0 14M37 12a17 17 0 0 1 0 24" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>`),
  mute: wrap(`<path d="M8 19h8l10-8v26l-10-8H8Z" fill="currentColor"/><path d="M33 18l10 12M43 18 33 30" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>`),
  bolt: wrap(`<path d="M28 4 10 27h12l-3 17 19-25H26Z" fill="currentColor"/>`),
  bulb: wrap(`<path d="M24 5a12 12 0 0 0-6 22v6h12v-6A12 12 0 0 0 24 5Z" fill="currentColor"/><path d="M19 38h10v4a5 5 0 0 1-10 0Z" fill="currentColor"/>`),
  lock: wrap(`<rect x="10" y="20" width="28" height="22" rx="6" fill="currentColor"/><path d="M16 20v-5a8 8 0 0 1 16 0v5" stroke="currentColor" stroke-width="5" fill="none"/>`),
  star: `<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true"><path d="m24 4 6.2 13.2 14.4 1.8-10.6 9.9 2.7 14.3L24 36.2 11.3 43.2 14 28.9 3.4 19l14.4-1.8Z" fill="currentColor" stroke="rgba(0,0,0,.12)" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
};
