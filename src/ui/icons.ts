/** Lines of each icon in a square of 24 units. */
const ICONS: Readonly<Record<string, string>> = {
  new: 'M14 3H6v18h12V7zM14 3v4h4M12 11v6M9 14h6',
  open: 'M3 19V5h6l2 3h9v3M3 19l3-8h16l-3 8z',
  save: 'M4 4h13l3 3v13H4zM8 4v5h7V4M8 20v-6h8v6',
  'save-as': 'M11 20H4V4h13l3 3v3M8 4v5h7V4M13.5 21l.8-3.3 5.2-5.2 2.5 2.5-5.2 5.2z',
  'auto-save': 'M11 20H4V4h13l3 3v4M8 4v5h7V4M17 13.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8M17 15.5v2l1.5 1',
  export: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
  undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10H9',
  redo: 'm16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h5',
  'add-child': 'M3 4h9v5H3zM7 9v8h5M17 13v8M13 17h8',
  'add-sibling': 'M4 4h13v5H4zM4 15h6v5H4zM17 13v8M13 17h8',
  rename: 'm4 20 1-5L16 4l4 4L9 19zM14 6l4 4',
  duplicate: 'M9 9h11v11H9zM5 15H4V4h11v1',
  refer: 'M4 4h6v5H4zM14 15h6v5h-6zM10 6.5h1.5M14.5 6.5h.1M17 8.5v.1M17 11.5v.1',
  arrows: 'M4 8h16M16 4l4 4-4 4M20 16H4M8 12l-4 4 4 4',
  delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  'move-up': 'M12 20V5M6 11l6-6 6 6',
  'move-down': 'M12 4v15M6 13l6 6 6-6',
  'move-out': 'M20 5H10M20 12h-9M20 19H10M7 8l-4 4 4 4',
  'move-in': 'M20 5H10M20 12h-9M20 19H10M3 8l4 4-4 4',
  // The tree as in the sign for one branch, with a line that it grows to or goes back from.
  'level-more': 'M3 9h6v6H3zM9 12h4M13 5v14M13 5h3M13 19h3M17.5 12h5M20 9.5v5',
  'level-less': 'M3 9h6v6H3zM9 12h4M13 5v14M13 5h3M13 19h3M17.5 12h5',
  collapse: 'M3 9h7v6H3zM10 12h4M17.5 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M16 12h3',
  find: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 21 21',
  filter: 'M4 5h16l-6.5 7.5V19l-3 1.5v-8z',
  notes: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
  'theme-system': 'M3 4h18v12H3zM9 20h6M12 16v4',
  'theme-light':
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
  'theme-dark': 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.700M12 16.5v.1',
  details: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 7.5v.1',
  'zoom-in': 'M12 5v14M5 12h14',
  'zoom-out': 'M5 12h14',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  map: 'M3 5h18v14H3zM12 11h6v5h-6z',
  problem: 'M12 4 2.5 20h19zM12 10v5M12 17.5v.1',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6 6 18',
  previous: 'm6 15 6-6 6 6',
  next: 'm6 9 6 6 6-6',
};

const SVG = 'http://www.w3.org/2000/svg';

/** Draws an icon in front of the text of an element, or replaces the icon that is there. */
export function setIcon(element: Element, name: string): void {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', ICONS[name] ?? '');
  svg.append(path);
  element.querySelector('.icon')?.remove();
  element.prepend(svg);
}

/** Draws the icons that the page names in `data-icon`. */
export function addIcons(root: ParentNode): void {
  for (const element of root.querySelectorAll<HTMLElement>('[data-icon]')) {
    setIcon(element, element.dataset['icon'] ?? '');
  }
}
