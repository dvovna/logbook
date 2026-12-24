import {
  BadRequestException,
  Body,
  Get,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import UserRole from '@common/enums/user-role.enum';
import { WebAddressService } from '@common/services/web-address.service';
import { readCookie } from '@common/utils/cookies';
import { SignUpService } from 'src/accounts/sign-up.service';
import { SealedCookies } from 'src/web/sign-in/sealed-cookies';
import { STARTER_COOKIE } from 'src/web/sign-in/sign-up.controller';
import { IGooglePerson } from 'src/accounts/google-accounts.repository';
import {
  GoogleAccountsService,
  IGoogleAccount,
} from 'src/accounts/google-accounts.service';
import { LeavingSlackService } from 'src/accounts/leaving-slack.service';
import { html } from 'src/web/pages/html';
import { messagePage } from 'src/web/pages/layout';
import {
  SESSION_COOKIE,
  setSessionCookie,
} from 'src/web/sessions/session-cookie';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';
import { GoogleSignInService } from 'src/web/sign-in/google-sign-in.service';
import {
  rememberAttempt,
  SIGN_IN_EXPIRED,
  SignInPurpose,
  takeAttempt,
} from 'src/web/sign-in/oidc';
import { refuseUnknown } from 'src/web/sign-in/unknown-account';
import { PublicPages } from 'src/web/web-controller.decorator';
import { SameOriginGuard } from 'src/web/web.guards';

const CHOICE_COOKIE = '__Host-logbook_choice';

const PRIVATE_ACCOUNT =
  'This is a private Google account. Choose the one of your company.';

interface IChoice {
  subject: string;
  people: Pick<IGooglePerson, 'userId' | 'slackTeamId'>[];
}

@PublicPages('app/sign-in/google')
export class GoogleController {
  public constructor(
    private readonly googleSignIn: GoogleSignInService,
    private readonly accounts: GoogleAccountsService,
    private readonly leaving: LeavingSlackService,
    private readonly sessions: WebSessionsService,
    private readonly address: WebAddressService,
    private readonly signUp: SignUpService,
    private readonly cookies: SealedCookies,
  ) {}

  // Links, not forms: a form that ends on Google's site is against the
  // pages' policy. All a stranger's link can do is start what the person
  // then sees through at Google.
  @Get()
  public signIn(@Res() res: Response) {
    this.begin(res, 'in');
  }

  @Get('connect')
  public connect(@Res() res: Response) {
    this.begin(res, 'connect');
  }

  @Get('domain')
  public domain(@Res() res: Response) {
    this.begin(res, 'domain');
  }

  @Get('start')
  public start(@Res() res: Response) {
    if (!this.address.signUpOn) {
      throw new NotFoundException();
    }

    this.begin(res, 'start');
  }

  @Get('callback')
  public async finish(
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Query('error') error: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    this.assertOn();

    const attempt = takeAttempt(req, res, state);

    if (error) {
      return res.redirect(303, backFrom(attempt?.purpose));
    }

    if (!attempt || typeof code !== 'string') {
      throw new BadRequestException(SIGN_IN_EXPIRED);
    }

    const account = await this.googleSignIn.finish(code, attempt.nonce);

    if (attempt.purpose === 'in') {
      return account ? this.enter(account, res) : refuseUnknown(res);
    }

    if (attempt.purpose === 'start') {
      return this.startCompany(account, res);
    }

    const user = await this.sessions.find(
      readCookie(req, SESSION_COOKIE) ?? '',
    );

    if (!user) {
      return res.redirect(303, '/app/sign-in');
    }

    if (!account) {
      throw new BadRequestException(PRIVATE_ACCOUNT);
    }

    if (attempt.purpose === 'connect') {
      await this.accounts.connect(user, account);
    } else if (user.role === UserRole.Admin) {
      await this.leaving.addDomain(user, account);
    }

    return res.redirect(303, backFrom(attempt.purpose));
  }

  @Post('choose')
  @UseGuards(SameOriginGuard)
  public async choose(
    @Body() body: Record<string, unknown> | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    this.assertOn();

    const choice = this.cookies.read<IChoice>(req, CHOICE_COOKIE);
    const person = choice?.people.find(
      ({ slackTeamId }) => slackTeamId === body?.workspace,
    );

    this.cookies.clear(res, CHOICE_COOKIE);

    if (!choice || !person) {
      throw new BadRequestException(SIGN_IN_EXPIRED);
    }

    return this.enterAs(person, choice.subject, res);
  }

  private assertOn() {
    if (!this.address.googleOn) {
      throw new NotFoundException();
    }
  }

  private begin(res: Response, purpose: SignInPurpose) {
    this.assertOn();

    const { url, ...attempt } = this.googleSignIn.start();

    rememberAttempt(res, attempt, purpose);
    res.redirect(303, url);
  }

  // Whoever is in Logbook already comes in instead.
  private async startCompany(account: IGoogleAccount | null, res: Response) {
    if (!account) {
      throw new BadRequestException(PRIVATE_ACCOUNT);
    }

    if ((await this.accounts.findPeople(account)).length) {
      return this.enter(account, res);
    }

    await this.signUp.assertFree(account.domain);
    this.cookies.set(res, STARTER_COOKIE, account);

    return res.redirect(303, '/app/start/company');
  }

  private async enter(account: IGoogleAccount, res: Response) {
    const people = await this.accounts.findPeople(account);

    if (people.length === 0) {
      return refuseUnknown(res);
    }

    if (people.length === 1) {
      return this.enterAs(people[0], account.subject, res);
    }

    const choice: IChoice = {
      subject: account.subject,
      people: people.map(({ userId, slackTeamId }) => ({
        userId,
        slackTeamId,
      })),
    };

    this.cookies.set(res, CHOICE_COOKIE, choice);

    return res.type('html').send(
      messagePage({
        title: 'Which workspace?',
        body: html`<form
          method="post"
          action="/app/sign-in/google/choose"
          class="stack"
        >
          ${people.map(
            ({ slackTeamId, workspaceName }) =>
              html`<button
                class="button button--quiet"
                name="workspace"
                value="${slackTeamId}"
              >
                ${workspaceName}
              </button>`,
          )}
        </form>`,
      }),
    );
  }

  private async enterAs(
    { userId, slackTeamId }: Pick<IGooglePerson, 'userId' | 'slackTeamId'>,
    subject: string,
    res: Response,
  ) {
    const token =
      (await this.accounts.remember({ userId, slackTeamId }, subject)) &&
      (await this.sessions.create({ id: userId, slack_team_id: slackTeamId }));

    if (!token) {
      return refuseUnknown(res);
    }

    setSessionCookie(res, token);

    return res.redirect(303, '/app');
  }
}

const backFrom = (purpose?: SignInPurpose) =>
  purpose === 'connect'
    ? '/app/account'
    : purpose === 'domain'
      ? '/app/settings'
      : purpose === 'start'
        ? '/app/start'
        : '/app/sign-in';
