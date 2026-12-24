import { html } from 'src/web/pages/html';

interface IPeriodLink {
  href: string;
  label: string;
}

// The period on show between the ones before and after it, and the way back
// to now.
export const periodNav = ({
  shown,
  before,
  after,
  now,
}: {
  shown: string;
  before: IPeriodLink;
  after: IPeriodLink;
  now: IPeriodLink;
}) =>
  html`<nav class="period" aria-label="Period">
    <div class="period-steps">
      <a href="${before.href}" aria-label="${before.label}">‹</a>
      <span>${shown}</span>
      <a href="${after.href}" aria-label="${after.label}">›</a>
    </div>
    <a class="period-now" href="${now.href}">${now.label}</a>
  </nav>`;
