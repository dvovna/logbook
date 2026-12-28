import { Html, html } from 'src/web/pages/html';

// Lines on a 20 by 20 grid, in the colour of the text beside them.
const icon = (lines: Html) =>
  html`<svg class="icon" viewBox="0 0 20 20" aria-hidden="true">${lines}</svg>`;

export const ICONS = {
  calendar: icon(
    html`<rect x="3" y="4.5" width="14" height="12.5" rx="2" />
      <path d="M3 8.5h14M7 2.5v4M13 2.5v4" />`,
  ),
  sun: icon(
    html`<circle cx="10" cy="10" r="3.5" />
      <path
        d="M10 2v1.8M10 16.2V18M2 10h1.8M16.2 10H18M4.3 4.3l1.3 1.3M14.4 14.4l1.3 1.3M4.3 15.7l1.3-1.3M14.4 5.6l1.3-1.3"
      />`,
  ),
  clock: icon(
    html`<circle cx="10" cy="10" r="7" /> <path d="M10 6v4l2.7 1.8" />`,
  ),
  check: icon(
    html`<rect x="3" y="3" width="14" height="14" rx="3" />
      <path d="M6.7 10.2l2.3 2.3 4.4-4.8" />`,
  ),
  folder: icon(
    html`<path
      d="M2.5 5.5A1.5 1.5 0 0 1 4 4h3.5l2 2H16a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5z"
    />`,
  ),
  person: icon(
    html`<circle cx="10" cy="6.5" r="3.2" />
      <path d="M3.8 17c.5-3.6 3-5.4 6.2-5.4s5.7 1.8 6.2 5.4" />`,
  ),
  people: icon(
    html`<circle cx="7" cy="7" r="2.7" />
      <circle cx="14" cy="8" r="2.1" />
      <path
        d="M2 16c.3-3 2.2-4.6 5-4.6s4.7 1.6 5 4.6M13.5 12.5c2.5-.2 4 1 4.5 3.5"
      />`,
  ),
  document: icon(html`<path d="M5 2.5h7L15.5 6v11.5H5zM8 9.5h5M8 13h5" />`),
  download: icon(
    html`<path d="M10 3v9M6.5 8.8l3.5 3.5 3.5-3.5M3.5 16.5h13" />`,
  ),
  sliders: icon(
    html`<path d="M3 6h8M15 6h2M3 14h2M9 14h8" />
      <circle cx="13" cy="6" r="2" />
      <circle cx="7" cy="14" r="2" />`,
  ),
};
