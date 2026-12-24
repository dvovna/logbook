import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import EnvironmentVariable from '@common/enums/environment-variable.enum';
import { WebAddressService } from '@common/services/web-address.service';
import { IGoogleAccount } from 'src/accounts/google-accounts.service';
import { GoogleOauthClient } from 'src/api-clients/third-party/google-oauth.client';
import {
  claimsIn,
  isExpired,
  ISignInAttempt,
  newAttempt,
  SIGN_IN_EXPIRED,
} from 'src/web/sign-in/oidc';

const GOOGLE_CALLBACK_PATH = '/app/sign-in/google/callback';

const claimsSchema = z.object({
  iss: z.enum(['https://accounts.google.com', 'accounts.google.com']),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  sub: z.string().min(1),
  email: z.string().optional(),
  email_verified: z.union([z.boolean(), z.string()]).optional(),
  hd: z.string().optional(),
});

@Injectable()
export class GoogleSignInService {
  public constructor(
    private readonly google: GoogleOauthClient,
    private readonly config: ConfigService,
    private readonly address: WebAddressService,
  ) {}

  public start(): ISignInAttempt & { url: string } {
    const attempt = newAttempt();
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');

    url.search = new URLSearchParams({
      response_type: 'code',
      scope: 'openid email',
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      // People have a private account beside the company's.
      prompt: 'select_account',
      ...attempt,
    }).toString();

    return { ...attempt, url: url.toString() };
  }

  // Null for an account outside a Google Workspace: only there does Google
  // vouch for the email (`email_verified` with `hd`).
  public async finish(
    code: string,
    nonce: string,
  ): Promise<IGoogleAccount | null> {
    const idToken = await this.google
      .exchange({
        code,
        clientId: this.clientId,
        clientSecret: this.config.getOrThrow<string>(
          EnvironmentVariable.GoogleClientSecret,
        ),
        redirectUri: this.redirectUri,
      })
      .catch((error: { response?: { status?: number } }) => {
        // Google's word on a code that is made up, used or old.
        throw error.response?.status === 400
          ? new BadRequestException(SIGN_IN_EXPIRED)
          : error;
      });
    const parsed = claimsSchema.safeParse(claimsIn(idToken));

    if (
      !parsed.success ||
      parsed.data.aud !== this.clientId ||
      parsed.data.nonce !== nonce ||
      isExpired(parsed.data.exp)
    ) {
      throw new BadRequestException(SIGN_IN_EXPIRED);
    }

    const { sub, email, email_verified: verified, hd } = parsed.data;

    return email && hd && (verified === true || verified === 'true')
      ? { subject: sub, email, domain: hd.toLowerCase() }
      : null;
  }

  private get clientId() {
    return this.config.getOrThrow<string>(EnvironmentVariable.GoogleClientId);
  }

  private get redirectUri() {
    return `${this.address.origin}${GOOGLE_CALLBACK_PATH}`;
  }
}
