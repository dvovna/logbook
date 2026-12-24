import { Response } from 'express';
import { html } from 'src/web/pages/html';
import { messagePage } from 'src/web/pages/layout';

const UNKNOWN_ACCOUNT = "Logbook doesn't know this account. Ask your admin.";

// Unknown, inactive, another domain, uninstalled: one answer, so that it
// tells nobody who works where.
export const refuseUnknown = (res: Response) =>
  res
    .status(403)
    .type('html')
    .send(
      messagePage({
        title: 'No access',
        body: html`<p>${UNKNOWN_ACCOUNT}</p>
          <p><a href="/app/sign-in">Sign in with another account</a></p>`,
      }),
    );
