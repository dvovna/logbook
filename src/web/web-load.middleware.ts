import { NextFunction, Request, Response } from 'express';
import { readCookie } from '@common/utils/cookies';
import { ConcurrencyLimit } from '@common/utils/concurrency-limit';
import { html } from 'src/web/pages/html';
import { messagePage } from 'src/web/pages/layout';
import { SESSION_COOKIE } from 'src/web/sessions/session-cookie';

// How much of the process the web may take. The Slack bot shares it and the
// database's connections (DATABASE_POOL_SIZE, 10), and Slack waits 3 seconds
// for its answers: pages wait for each other instead.
export const WEB_LOAD_LIMITS = {
  // Pages made at once.
  running: 3,
  // Requests of one browser, running and waiting. A person has a few tabs.
  perSession: 8,
  // Everybody's.
  waiting: 60,
};

// Downloads take minutes and have limits of their own (ExportController).
const isDownload = (req: Request) =>
  req.method === 'POST' && /^\/export\//i.test(req.path);

const refuse = (res: Response, status: number, message: string) =>
  res
    .status(status)
    .set({ 'Retry-After': '5', 'Cache-Control': 'no-store' })
    .type('html')
    .send(
      messagePage({
        title: 'One moment',
        body: html`<p>${message}</p>
          <p><a href="/app">Try again</a></p>`,
      }),
    );

// Mounted on /app, before Nest's own handling: a refused request costs no
// query.
export const webLoadMiddleware = () => {
  const slots = new ConcurrencyLimit(WEB_LOAD_LIMITS.running);
  const ofSession = new Map<string, number>();
  let inside = 0;

  return async (req: Request, res: Response, next: NextFunction) => {
    if (isDownload(req)) {
      next();

      return;
    }

    // Without a session there is little to do, and nobody to count it for.
    const session = readCookie(req, SESSION_COOKIE);
    const count = session ? (ofSession.get(session) ?? 0) : 0;

    if (count >= WEB_LOAD_LIMITS.perSession) {
      refuse(res, 429, 'That was a lot at once. Try again in a few seconds.');

      return;
    }

    if (inside >= WEB_LOAD_LIMITS.running + WEB_LOAD_LIMITS.waiting) {
      refuse(res, 503, 'Logbook is busy. Try again in a few seconds.');

      return;
    }

    inside += 1;

    if (session) {
      ofSession.set(session, count + 1);
    }

    const release = await slots.acquire();
    let isOver = false;
    const leave = () => {
      if (isOver) {
        return;
      }

      isOver = true;
      release();
      inside -= 1;

      if (session) {
        const left = ofSession.get(session)! - 1;

        if (left) {
          ofSession.set(session, left);
        } else {
          ofSession.delete(session);
        }
      }
    };

    // The person left while waiting: nothing to make.
    if (res.destroyed || res.closed) {
      leave();

      return;
    }

    // `finish`: the page is made and handed over. A slow reader keeps no slot.
    res.once('finish', leave);
    res.once('close', leave);
    next();
  };
};
