import { randomUUID } from 'crypto';
import { GoogleOauthClient } from 'src/api-clients/third-party/google-oauth.client';

export interface IFakeGoogleAccount {
  sub: string;
  email: string;
  // The Google Workspace; null for a private account.
  hd: string | null;
  email_verified: boolean;
  nonce: string;
  aud: string;
  iss: string;
  // Seconds from now.
  expiresIn: number;
}

type PublicMethods<T> = Pick<T, keyof T>;

// Google's token endpoint: a code works once.
export class FakeGoogleOauthClient implements PublicMethods<GoogleOauthClient> {
  private readonly signIns = new Map<string, Partial<IFakeGoogleAccount>>();

  public addSignIn(code: string, account: Partial<IFakeGoogleAccount>) {
    this.signIns.set(code, account);
  }

  public exchange({
    code,
    clientId,
  }: Parameters<GoogleOauthClient['exchange']>[0]): Promise<string> {
    const account = this.signIns.get(code);

    if (!account) {
      return Promise.reject(new Error('invalid_grant'));
    }

    this.signIns.delete(code);

    const { hd, expiresIn = 300, ...claims } = account;
    const payload = {
      iss: 'https://accounts.google.com',
      aud: clientId,
      sub: randomUUID(),
      email_verified: true,
      exp: Math.floor(Date.now() / 1000) + expiresIn,
      ...(hd === null
        ? {}
        : { hd: hd ?? account.email?.split('@')[1].toLowerCase() }),
      ...claims,
    };

    return Promise.resolve(
      [
        'x',
        Buffer.from(JSON.stringify(payload)).toString('base64url'),
        'x',
      ].join('.'),
    );
  }
}
