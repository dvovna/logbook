import { Html, html } from 'src/web/pages/html';

// How a panel lies over its page: in the middle, in the middle and as wide as
// a week, or along the right edge for a form longer than a few fields.
export type PanelKind = 'dialog' | 'wide' | 'drawer';

interface IPanel {
  title: string;
  kind: PanelKind;
  body: Html;
}

const CLOSE = '×';

// The place in a list a panel was opened from: its address ends with it, so
// that the list stays where it was under the panel and after it.
export const placeOf = (id: string) => `at-${id}`;

// A panel the browser opens itself, at once: Esc and a click beside it close
// it. For a form that needs nothing the page hasn't read. What it sends goes
// to an address that answers an error with `openPanel`.
export const popup = (id: string, { title, kind, body }: IPanel) =>
  html`<div
    id="${id}"
    popover
    role="dialog"
    aria-labelledby="${id}-title"
    class="sheet-panel sheet-panel--${kind}"
  >
    <div class="sheet-head">
      <h2 id="${id}-title">${title}</h2>
      <button
        type="button"
        class="close"
        popovertarget="${id}"
        popovertargetaction="hide"
        aria-label="Close"
      >
        ${CLOSE}
      </button>
    </div>
    ${body}
  </div>`;

export const popupButton = (
  id: string,
  label: string,
  { kind = '', name }: { kind?: string; name?: string } = {},
) =>
  html`<button
    type="button"
    class="button ${kind}"
    popovertarget="${id}"
    ${name && html`aria-label="${name}"`}
  >
    ${label}
  </button>`;

export interface IOpenPanel extends IPanel {
  // The page under it, where closing goes.
  closes: string;
  notice?: string | null;
  // It came back with an error: it was open already.
  again?: boolean;
}

// A panel that comes with its page: a form with an address of its own.
export const openPanel = ({
  title,
  kind,
  body,
  closes,
  notice,
  again,
}: IOpenPanel) =>
  html`<div class="over${again && ' over--again'}">
    <a class="shade" href="${closes}" tabindex="-1" aria-hidden="true"></a>
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="panel-title"
      tabindex="-1"
      autofocus
      class="sheet-panel sheet-panel--${kind}"
    >
      <div class="sheet-head">
        <h1 id="panel-title">${title}</h1>
        <a class="close" href="${closes}" aria-label="Close">${CLOSE}</a>
      </div>
      ${notice && html`<p class="notice" role="status">${notice}</p>`} ${body}
    </section>
  </div>`;
