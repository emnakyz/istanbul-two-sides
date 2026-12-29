/** Own line drawings for the touch buttons, 24 x 24. */
const PATHS = {
  jump: 'M12 20V6M6 11l6-6 6 6M6 21h12', run: 'M5 5l7 7-7 7M12 5l7 7-7 7', camera: 'M4 7h4l2-2h4l2 2h4v12H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7', talk: 'M4 5h16v11h-8l-5 4v-4H4zM8 9.5h8M8 12.5h5',
  enter: 'M10 4h9v16h-9M4 12h10M10 8l4 4-4 4', leave: 'M14 4H5v16h9M10 12h10M16 8l4 4-4 4', pause: 'M8 5v14M16 5v14', map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', close: 'M6 6l12 12M18 6L6 18',
  horn: 'M4 10v4h4l6 4V6l-6 4zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11', lights: 'M13 6a6 6 0 0 0 0 12 13 13 0 0 0 0-12M10 8H4M9 12H3M10 16H4', hand: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14M10.5 15.5v-7h2a2 2 0 0 1 0 4h-2M3 7a10 10 0 0 0 0 10M21 7a10 10 0 0 1 0 10', reset: 'M5 12a7 7 0 1 0 2.5-5.4M7 3v4h4M12 9v3.5l2.5 1.5',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', gas: 'M12 19V6M7 11l5-5 5 5', brake: 'M7 7h10v10H7z', wheel: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4M3.2 11l6.8 1M20.8 11L14 12M12 14v7',
  shutter: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6', earlier: 'M12 7v5l-3 2M12 21a9 9 0 1 0-8.5-6M3 20v-5h5', later: 'M12 7v5l3 2M12 21a9 9 0 1 1 8.5-6M21 20v-5h-5', stick: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6', turn: 'M8 3h8v18H8zM3 9a9 9 0 0 0 0 6M21 9a9 9 0 0 1 0 6',
} as const;
export type Icon = keyof typeof PATHS;
export function icon(k: Icon): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', PATHS[k]); s.append(p); return s;
}
