'use strict';
// 資源・UI のアイコン（SVG）。資源は「形」＋「色」で区別する
(() => {
const D = '#0b1220';   // 輪郭
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return '#' + [n >> 16, n >> 8 & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join(''); };
// 形（viewBox 0 0 24 24）。c=基本色
const SHAPES = {
  ore: c => `<path d="M4 16 L6 7 L12 4 L19 8 L20 16 L12 20 Z" fill="${shade(c,.75)}" stroke="${D}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M6 7 L12 4 L19 8 L12 11 Z" fill="${shade(c,1.15)}"/><path d="M12 11 L12 20" stroke="${D}" stroke-width=".8" opacity=".5"/>
    <path d="M8 13 l2 -1 1 2z M15 12 l2 1 -1 2z" fill="${shade(c,1.4)}"/>`,
  bio: c => `<path d="M12 21 C5 17 4 9 12 3 C20 9 19 17 12 21 Z" fill="${shade(c,.85)}" stroke="${D}" stroke-width="1.5"/>
    <path d="M12 20 L12 7 M12 12 L8.5 9.5 M12 15 L15.5 12" stroke="${shade(c,1.4)}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`,
  core: c => `<path d="M5 9 C5 4 10 3 13 4 C18 5 21 9 19 14 C17 19 11 21 7 18 C4 16 5 12 5 9 Z" fill="${shade(c,.7)}" stroke="${D}" stroke-width="1.5"/>
    <path d="M8 8 C10 6 13 6 15 8" stroke="${shade(c,1.4)}" stroke-width="1.4" fill="none" stroke-linecap="round"/><circle cx="13" cy="13" r="2.6" fill="${shade(c,1.3)}"/>`,
  gem: c => `<path d="M12 2 L20 9 L12 22 L4 9 Z" fill="${shade(c,.8)}" stroke="${D}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M4 9 L20 9 M12 2 L9 9 L12 22 L15 9 Z" stroke="${D}" stroke-width=".7" fill="none" opacity=".6"/><path d="M12 2 L9 9 L4 9 Z" fill="${shade(c,1.5)}" opacity=".85"/>`,
  stone: c => `<path d="M3 17 C3 12 6 8 11 8 C15 7 20 10 21 15 C21 19 17 20 12 20 C7 20 3 20 3 17 Z" fill="${shade(c,.8)}" stroke="${D}" stroke-width="1.5"/>
    <path d="M7 12 C9 10 12 10 14 11" stroke="${shade(c,1.35)}" stroke-width="1.4" fill="none" stroke-linecap="round"/><circle cx="15" cy="15.5" r="1" fill="${shade(c,.55)}"/>`,
  seed: c => `<ellipse cx="9" cy="14" rx="4" ry="5.5" transform="rotate(-25 9 14)" fill="${shade(c,.8)}" stroke="${D}" stroke-width="1.4"/>
    <ellipse cx="15.5" cy="11" rx="3.6" ry="5" transform="rotate(20 15.5 11)" fill="${shade(c,1)}" stroke="${D}" stroke-width="1.4"/>
    <path d="M15 7.5 q1.5 2 .6 5" stroke="${shade(c,1.5)}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`,
  crop: c => `<circle cx="12" cy="14" r="7" fill="${shade(c,.85)}" stroke="${D}" stroke-width="1.5"/>
    <path d="M12 7 C12 4 14 3 16 3 C16 5 14 7 12 7 Z" fill="#6cc46a" stroke="${D}" stroke-width="1.1"/>
    <ellipse cx="9.5" cy="11.5" rx="2" ry="1.4" fill="${shade(c,1.5)}" opacity=".8"/>`,
  data: c => `<rect x="5" y="5" width="14" height="14" rx="2" fill="#123048" stroke="${c}" stroke-width="1.5"/>
    <path d="M9 2v3M12 2v3M15 2v3M9 19v3M12 19v3M15 19v3M2 9h3M2 12h3M2 15h3M19 9h3M19 12h3M19 15h3" stroke="${c}" stroke-width="1.3"/><rect x="9" y="9" width="6" height="6" fill="${c}" opacity=".85"/>`,
  sg: () => `<path d="M12 2 L21 9 L12 22 L3 9 Z" fill="#7ad8ff" stroke="${D}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M3 9 H21 M12 2 L8 9 L12 22 L16 9 Z" stroke="#1a4a78" stroke-width=".8" fill="none"/><path d="M12 2 L8 9 H3 Z" fill="#e0f8ff"/><path d="M16 9 L21 9 L12 22 Z" fill="#3a9ad8" opacity=".8"/>`,
  cr: () => `<path d="M12 2 L21 7 L21 17 L12 22 L3 17 L3 7 Z" fill="#e8b84a" stroke="${D}" stroke-width="1.5"/>
    <path d="M12 4.5 L19 8.5 L19 15.5 L12 19.5 L5 15.5 L5 8.5 Z" fill="none" stroke="#fff3c0" stroke-width=".8" opacity=".7"/>
    <path d="M15 9.2 A4 4 0 1 0 15 14.8" stroke="#5a3a08" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
};
// UI アイコン（線画、色は currentColor）
const LINE = {
  base: '<path d="M3 20h18M5 20v-7a7 7 0 0 1 14 0v7M9 20v-4h6v4M12 6V3"/>',
  map: '<circle cx="12" cy="12" r="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-20 12 12)"/>',
  factory: '<path d="M3 21V10l5 3V10l5 3V6h4l1 15zM3 21h18"/><path d="M16 9h2"/>',
  lab: '<path d="M9 3h6M10 3v6l-5 10a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7.5 15h9"/>',
  dex: '<path d="M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  slot: '<path d="M4 20V14M9 20V10M14 20V6M19 20V3"/>',
  ai: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/><path d="M10 10h4v4h-4z"/>',
  loop: '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  warn: '<path d="M12 3L2 20h20z"/><path d="M12 10v4M12 17v.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  up: '<path d="M12 20V5M6 11l6-6 6 6"/>',
  contract: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  sword: '<path d="M14 4l6 0 0 6-9 9-3-3zM5 16l3 3M3 21l3-3"/>',
  planet: '<circle cx="12" cy="12" r="6"/><path d="M3 15c3 2 15-2 18-7"/>',
  trade: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  farm: '<path d="M12 21V11M12 11c0-4 3-6 7-6 0 4-3 6-7 6zM12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5z"/><path d="M4 21h16"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  chip: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
  fuel: '<path d="M6 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16zM6 11h10M16 8l3 3v7a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  pick: '<path d="M4 20l9-9M14 4c3 0 6 2 7 5-3-1-6-1-9 1M14 4c-1 3-1 6 1 9"/>',
  again: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
};
const svg = (inner, size, cls = '', extra = '') => `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${inner}</svg>`;
const ICONS = {
  // 資源アイコン: id は DATA.ITEMS のキー、または 'cr'
  item(id, size = 18) {
    if (id === 'cr') return svg(SHAPES.cr(), size, 'res');
    if (id === 'sg') return svg(SHAPES.sg(), size, 'res rare');   // 星晶
    const it = DATA.ITEMS[id]; return svg(SHAPES[it.kind](it.c), size, 'res' + (it.rare ? ' rare' : ''));
  },
  ui(name, size = 18, cls = '') { return svg(LINE[name], size, 'line ' + cls, 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'); },
};
window.ICONS = ICONS;
})();
