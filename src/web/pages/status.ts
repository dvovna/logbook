import { ILabel } from 'src/labels/labels';
import { html } from 'src/web/pages/html';

// A status in the dictionary's words, without its emoji, and the reason of a
// rejection under it.
export const status = (value: string, label: ILabel, reason?: string | null) =>
  html`<span class="status status--${value}">${label.label}</span>
    ${reason && html`<span class="reason">${reason}</span>`}`;
