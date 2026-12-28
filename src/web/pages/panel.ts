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

const LEAVE = 'leave';

// Closes a panel that came with its page. Once a field of it was changed (or
// has the cursor), app.css shows the second of the two instead, which asks
// first: without a script nothing else can.
export const leave = (
  closes: string,
  { label = 'Cancel', kind = 'link', name }: ILeave = {},
) =>
  html`<a
      class="${kind} leave"
      href="${closes}"
      ${name && html`aria-label="${name}"`}
      >${label}</a
    ><button
      type="button"
      class="${kind} leave-ask"
      popovertarget="${LEAVE}"
      ${name && html`aria-label="${name}"`}
    >
      ${label}
    </button>`;

interface ILeave {
  label?: string;
  kind?: string;
  // For those who don't see it.
  name?: string;
}

export interface IOpenPanel extends IPanel {
  // The page under it, where closing goes.
  closes: string;
  notice?: string | null;
  // It came back with an error: it was open already.
  again?: boolean;
  // It holds what was typed and isn't saved.
  unsaved?: boolean;
  // Its fields only choose what it shows.
  nothingToLose?: boolean;
  // A field of it takes the cursor.
  focusInside?: boolean;
}

// A panel that comes with its page: a form with an address of its own.
export const openPanel = ({
  title,
  kind,
  body,
  closes,
  notice,
  again,
  unsaved,
  nothingToLose,
  focusInside,
}: IOpenPanel) =>
  html`<div
    class="over${again && ' over--again'}${unsaved && ' over--unsaved'}${!nothingToLose && ' over--asks'}"
  >
    <a
      class="shade leave"
      href="${closes}"
      tabindex="-1"
      aria-hidden="true"
    ></a>
    <button
      type="button"
      class="shade leave-ask"
      popovertarget="${LEAVE}"
      tabindex="-1"
      aria-hidden="true"
    ></button>
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="panel-title"
      tabindex="-1"
      ${!focusInside && html`autofocus`}
      class="sheet-panel sheet-panel--${kind}"
    >
      <div class="sheet-head">
        <h1 id="panel-title">${title}</h1>
        ${leave(closes, { label: CLOSE, kind: 'close', name: 'Close' })}
      </div>
      ${notice && html`<p class="notice" role="status">${notice}</p>`} ${body}
    </section>
    ${popup(LEAVE, {
      title: 'Close without saving?',
      kind: 'dialog',
      body: html`<p>What you changed here isn't saved.</p>
        <div class="actions">
          <button
            type="button"
            class="button"
            popovertarget="${LEAVE}"
            popovertargetaction="hide"
          >
            Keep editing
          </button>
          <a class="button button--quiet" href="${closes}"
            >Close without saving</a
          >
        </div>`,
    })}
  </div>`;
