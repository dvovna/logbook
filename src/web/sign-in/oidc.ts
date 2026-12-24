import { randomBytes } from 'crypto';
import { CookieOptions, Request, Response } from 'express';
import { readCookie, sameSecret } from '@common/utils/cookies';

// What Slack's and Google's sign-ins (OpenID Connect) have in common.

export const SIGN_IN_EXPIRED = 'This sign-in is no longer valid. Start again.';

// Clocks differ a little.
const LEEWAY_SECONDS = 60;

// What the answer is for: signing in, connecting an account to the person
// signed in, adding its domain to their workspace, or starting a workspace.
export type SignInPurpose = 'in' | 'connect' | 'domain' | 'start';

export interface ISignInAttempt {
  state: string;
  nonce: string;
}

export const newAttempt = (): ISignInAttempt => ({
  state: randomBytes(24).toString('hex'),
  nonce: randomBytes(24).toString('hex'),
});

// Binds the answer to the browser that asked, as the install's state does:
// `<state>.<nonce>.<purpose>`. `__Host-`: a neighbouring subdomain can't plant
// one of its own, and sign someone in as somebody else.
const ATTEMPT_COOKIE = '__Host-logbook_sign_in';
const ATTEMPT_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
};
const ATTEMPT_MS = 10 * 60 * 1000;

export const rememberAttempt = (
  res: Response,
  { state, nonce }: ISignInAttempt,
  purpose: SignInPurpose = 'in',
) =>
  res.cookie(ATTEMPT_COOKIE, `${state}.${nonce}.${purpose}`, {
    ...ATTEMPT_OPTIONS,
    maxAge: ATTEMPT_MS,
  });

// The attempt `state` answers, null when it is not this browser's. One answer
// a try, whatever it is.
export const takeAttempt = (
  req: Request,
  res: Response,
  state: unknown,
): { nonce: string; purpose: SignInPurpose } | null => {
  const [expected, nonce, purpose] = (
    readCookie(req, ATTEMPT_COOKIE) ?? ''
  ).split('.');

  res.clearCookie(ATTEMPT_COOKIE, ATTEMPT_OPTIONS);

  return typeof state === 'string' && sameSecret(expected, state)
    ? { nonce, purpose: purpose as SignInPurpose }
    : null;
};

// The claims of an ID token. It came straight from the provider over TLS, for
// the client secret, so its signature would say nothing more.
export const claimsIn = (idToken: string): unknown => {
  try {
    return JSON.parse(
      Buffer.from(idToken.split('.')[1], 'base64url').toString(),
    );
  } catch {
    return null;
  }
};

export const isExpired = (exp: number) =>
  exp + LEEWAY_SECONDS < Date.now() / 1000;
