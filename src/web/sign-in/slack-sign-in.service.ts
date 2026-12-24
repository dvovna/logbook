import {
  BadRequestException,
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import EnvironmentVariable from '@common/enums/environment-variable.enum';
import { WebAddressService } from '@common/services/web-address.service';
import { runInBackground } from '@common/utils/run-in-background';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import SlackApiClient, {
  slackErrorOf,
} from 'src/api-clients/third-party/slack-api.client';
import { retryAfterOf } from 'src/api-clients/third-party/slack-rate-limits';
import { ConcurrencyLimit } from '@common/utils/concurrency-limit';
import {
  claimsIn,
  isExpired,
  ISignInAttempt,
  newAttempt,
  SIGN_IN_EXPIRED,
} from 'src/web/sign-in/oidc';

export const SLACK_CALLBACK_PATH = '/app/sign-in/slack/callback';

const ISSUER = 'https://slack.com';

const claimsSchema = z.object({
  iss: z.literal(ISSUER),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  'https://slack.com/team_id': z.string(),
  'https://slack.com/user_id': z.string(),
});

// Sign in with Slack (OpenID Connect). A flow of its own, apart from the
// install's: Slack refuses these scopes together with others.
const TRY_LATER = 'Slack is busy. Try again in a minute.';

@Injectable()
export class SlackSignInService {
  private readonly logger = new Logger(SlackSignInService.name);
  // Asked of Slack at once, for everybody.
  private readonly exchanges = new ConcurrencyLimit(5);

  public constructor(
    private readonly slackApiClient: SlackApiClient,
    private readonly usersService: UsersService,
    private readonly config: ConfigService,
    private readonly address: WebAddressService,
  ) {}

  // `team`: the workspace to sign in to, so that Slack doesn't ask.
  public start(team?: string): ISignInAttempt & { url: string } {
    const attempt = newAttempt();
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
    const answer = await this.exchange(code);

    this.giveBack(answer.access_token);

    const claims = this.claimsOf(answer.id_token, nonce);
    const { user } = await this.usersService.findInWorkspaceBySlackIds(
      claims['https://slack.com/team_id'],
      claims['https://slack.com/user_id'],
    );

    return user;
  }

  private async exchange(code: string) {
    const release = this.exchanges.tryAcquire();

    if (!release) {
      throw new HttpException(TRY_LATER, HttpStatus.TOO_MANY_REQUESTS);
    }

    try {
      return await this.slackApiClient.exchangeSignInCode({
        code,
        client_id: this.clientId,
        client_secret: this.config.getOrThrow<string>(
          EnvironmentVariable.SlackClientSecret,
        ),
        redirect_uri: this.redirectUri,
      });
    } catch (error) {
      if (retryAfterOf(error) !== undefined) {
        throw new HttpException(TRY_LATER, HttpStatus.TOO_MANY_REQUESTS);
      }

      // Slack's word on a code that is made up, used or old.
      if (
        ['invalid_code', 'code_already_used'].includes(slackErrorOf(error)!)
      ) {
        throw new BadRequestException(SIGN_IN_EXPIRED);
      }

      throw error;
    } finally {
      release();
    }
  }

  private claimsOf(idToken: string, nonce: string) {
    const parsed = claimsSchema.safeParse(claimsIn(idToken));

    if (
      !parsed.success ||
      parsed.data.aud !== this.clientId ||
      parsed.data.nonce !== nonce ||
      isExpired(parsed.data.exp)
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
