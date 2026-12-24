import { html } from 'src/web/pages/html';

// `parts`: how many ZIPs the receipt files make, once asked for.
export const exportPage = (parts: number | null) =>
  html`<p>
      Everything your company keeps in Logbook, as spreadsheets in one ZIP:
      people, teams, time off, time entries with rates, billing and receipts. It
      holds personal data, so keep it somewhere safe.
    </p>
    <form method="post" action="/app/export/data">
      <button class="button">Download everything</button>
    </form>
    <h2>Receipt files</h2>
    ${
      parts === null
        ? html`<p>
              The photos and PDFs people sent, in ZIPs of about 20 MB each.
            </p>
            <p>
              <a class="button button--quiet" href="/app/export?receipts=yes"
                >Prepare receipt files</a
              >
            </p>`
        : parts === 0
          ? html`<p>There are no receipt files.</p>`
          : html`<p>Download them one after another.</p>
              <div class="actions">
                ${Array.from(
                  { length: parts },
                  (_, i) =>
                    html`<form
                      method="post"
                      action="/app/export/receipts/${i + 1}"
                    >
                      <button class="button button--quiet">
                        Part ${i + 1} of ${parts}
                      </button>
                    </form>`,
                )}
              </div>`
    }`;
