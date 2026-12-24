import { Injectable } from '@nestjs/common';
import { CookieOptions, Request, Response } from 'express';
import { readCookie } from '@common/utils/cookies';
import { TokenCipherService } from '@modules/slack-teams/token-cipher.service';

const OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
};
const LIFETIME_MS = 10 * 60 * 1000;

// Who Google said it is, kept from one step of signing in to the next:
// encrypted, so that the browser can't change it. Each has its name inside, so
// that one doesn't pass for another.
@Injectable()
export class SealedCookies {
  public constructor(private readonly cipher: TokenCipherService) {}

  public set(res: Response, name: string, value: unknown) {
    const sealed = this.cipher.encrypt(
      JSON.stringify({ name, value, until: Date.now() + LIFETIME_MS }),
    );

    res.cookie(name, Buffer.from(sealed).toString('base64url'), {
      ...OPTIONS,
      maxAge: LIFETIME_MS,
    });
  }

  public read<T>(req: Request, name: string): T | null {
    const stored = Buffer.from(
      readCookie(req, name) ?? '',
      'base64url',
    ).toString();

    // The cipher gives back what isn't encrypted as it is, for old tokens:
    // here that is what somebody wrote themselves.
    if (!this.cipher.isEncrypted(stored)) {
      return null;
    }

    try {
      const sealed = JSON.parse(this.cipher.decrypt(stored)) as {
        name: string;
        value: T;
        until: number;
      };

      return sealed.name === name && sealed.until > Date.now()
        ? sealed.value
        : null;
    } catch {
      return null;
    }
  }

  public clear(res: Response, name: string) {
    res.clearCookie(name, OPTIONS);
  }
}
