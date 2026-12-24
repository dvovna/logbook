import { randomBytes } from 'crypto';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import EnvironmentVariable from '@common/enums/environment-variable.enum';
import { WebAddressService } from '@common/services/web-address.service';
import { runInBackground } from '@common/utils/run-in-background';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import SlackApiClient from 'src/api-clients/third-party/slack-api.client';

export const SLACK_CALLBACK_PATH = '/app/sign-in/slack/callback';

export const SIGN_IN_EXPIRED = 'This sign-in is no longer valid. Start again.';

const ISSUER = 'https://slack.com';
// Clocks differ a little.
const LEEWAY_SECONDS = 60;

const claimsSchema = z.object({
  iss: z.literal(ISSUER),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  'https://slack.com/team_id': z.string(),
  'https://slack.com/user_id': z.string(),
});

interface IOpenidAnswer {
  access_token?: string;
  id_token: string;
}

export interface ISignInAttempt {
  state: string;
  nonce: string;
}

const secret = () => randomBytes(24).toString('hex');

// Sign in with Slack (OpenID Connect). A flow of its own, apart from the
// install's: Slack refuses these scopes together with others.
@Injectable()
export class SlackSignInService {
  private readonly logger = new Logger(SlackSignInService.name);

  public constructor(
    private readonly slackApiClient: SlackApiClient,
    private readonly usersService: UsersService,
    private readonly config: ConfigService,
    private readonly address: WebAddressService,
  ) {}

  // `team`: the workspace to sign in to, so that Slack doesn't ask.
  public start(team?: string): ISignInAttempt & { url: string } {
    const attempt = { state: secret(), nonce: secret() };
    const url = new URL('https://slack.com/openid/connect/authorize');

    url.search = new URLSearchParams({
      response_type: 'code',
      scope: 'openid',
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      ...attempt,
      ...(team ? { team } : {}),
    }).toString();

    return { ...attempt, url: url.toString() };
  }

  // The person the code is for; null when Logbook doesn't know them.
  public async finish(
    code: string,
    nonce: string,
  ): Promise<IUserViewModel | null> {
    const answer = await this.slackApiClient.makeCall<IOpenidAnswer>(
      'openid.connect.token',
      {
        code,
        client_id: this.clientId,
        client_secret: this.config.getOrThrow<string>(
          EnvironmentVariable.SlackClientSecret,
        ),
        redirect_uri: this.redirectUri,
        grant_type: 'authorization_code',
      },
    );

    this.giveBack(answer.access_token);

    const claims = this.claimsOf(answer.id_token, nonce);
    const { user } = await this.usersService.findInWorkspaceBySlackIds(
      claims['https://slack.com/team_id'],
      claims['https://slack.com/user_id'],
    );

    return user;
  }

  // The token came straight from Slack over TLS, for the client secret, so
  // its signature says nothing more.
  private claimsOf(idToken: string, nonce: string) {
    const parsed = claimsSchema.safeParse(payloadOf(idToken));

    if (
      !parsed.success ||
      parsed.data.aud !== this.clientId ||
      parsed.data.nonce !== nonce ||
      parsed.data.exp + LEEWAY_SECONDS < Date.now() / 1000
    ) {
      throw new BadRequestException(SIGN_IN_EXPIRED);
    }

    return parsed.data;
  }

  // Slack also gives a token of the person's, which Logbook has no use for.
  private giveBack(accessToken?: string) {
    if (accessToken) {
      runInBackground(this.logger, 'revoke a sign-in token', () =>
        this.slackApiClient.makeCall('auth.revoke', {}, accessToken),
      );
    }
  }

  private get clientId() {
    return this.config.getOrThrow<string>(EnvironmentVariable.SlackClientId);
  }

  private get redirectUri() {
    return `${this.address.origin}${SLACK_CALLBACK_PATH}`;
  }
}

const payloadOf = (idToken: string): unknown => {
  try {
    return JSON.parse(
      Buffer.from(idToken.split('.')[1], 'base64url').toString(),
    );
  } catch {
    return null;
  }
};
