/** Inline SVG icons (24×24, stroke-based, drawn for this app). */

const wrap = (body: string, filled = false) =>
  `<svg class="icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" ${
    filled ? 'fill="currentColor" stroke="none"' : 'fill="none" stroke="currentColor"'
  } stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const icons = {
  play: wrap('<path d="M8.5 5.6v12.8a1 1 0 0 0 1.5.9l10-6.4a1 1 0 0 0 0-1.7l-10-6.4a1 1 0 0 0-1.5.8z"/>', true),
  pause: wrap('<rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/>', true),
  reset: wrap('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4v4.6h4.6"/>'),
  skip: wrap('<path d="M5.5 5.5l9.5 6.5-9.5 6.5z"/><path d="M19 5.5v13"/>'),
  sliders: wrap(
    '<path d="M3 6h10"/><path d="M18 6h3"/><circle cx="15.5" cy="6" r="2.2"/><path d="M3 12h3"/><path d="M11 12h10"/><circle cx="8.5" cy="12" r="2.2"/><path d="M3 18h12"/><path d="M20 18h1"/><circle cx="17.5" cy="18" r="2.2"/>',
  ),
  sun: wrap(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
  ),
  moon: wrap('<path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6z"/>'),
  keyboard: wrap(
    '<rect x="2.5" y="6" width="19" height="12" rx="2.2"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17.5 10h.01M7.5 14h9"/>',
  ),
  flame: wrap(
    '<path d="M12 3c.9 3.4 5.5 5.6 5.5 10.4a5.5 5.5 0 0 1-11 0c0-2.4 1.1-4 2.4-5.2.3 1.8 1.1 3 2.5 3.5C10.7 9 11.1 5.8 12 3z"/>',
  ),
  left: wrap('<path d="M14.5 6l-6 6 6 6"/>'),
  right: wrap('<path d="M9.5 6l6 6-6 6"/>'),
  close: wrap('<path d="M6 6l12 12M18 6L6 18"/>'),
  clock: wrap('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  target: wrap('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>'),
  headphones: wrap(
    '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.2" height="6.5" rx="1.6"/><rect x="16.8" y="14" width="4.2" height="6.5" rx="1.6"/>',
  ),
  check: wrap('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
};
