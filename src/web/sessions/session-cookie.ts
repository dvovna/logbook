import { CookieOptions, Response } from 'express';
import { SESSION_MS } from 'src/web/sessions/web-sessions.service';

// `__Host-`: browsers take it only over HTTPS, for this very host and all its
// paths, so that a neighbouring subdomain can't set one.
export const SESSION_COOKIE = '__Host-logbook';

const OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
};

export const setSessionCookie = (res: Response, token: string) =>
  res.cookie(SESSION_COOKIE, token, { ...OPTIONS, maxAge: SESSION_MS });

export const clearSessionCookie = (res: Response) =>
  res.clearCookie(SESSION_COOKIE, OPTIONS);
