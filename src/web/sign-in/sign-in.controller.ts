import { BadRequestException, Get, Query, Req, Res } from '@nestjs/common';
import { CookieOptions, Request, Response } from 'express';
import { readCookie, sameSecret } from '@common/utils/cookies';
import { html } from 'src/web/pages/html';
import { messagePage } from 'src/web/pages/layout';
import {
  SESSION_COOKIE,
  setSessionCookie,
} from 'src/web/sessions/session-cookie';
import { WorkspaceFeaturesService } from '@modules/slack-teams/workspace-features.service';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';
import {
  SIGN_IN_EXPIRED,
  SlackSignInService,
} from 'src/web/sign-in/slack-sign-in.service';
import { PublicPages } from 'src/web/web-controller.decorator';

// Binds the answer to the browser that asked, as the install's state does:
// `<state>.<nonce>`.
const ATTEMPT_COOKIE = 'logbook_sign_in';
const ATTEMPT_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/app/sign-in',
};
const UNKNOWN_ACCOUNT = "Logbook doesn't know this account. Ask your admin.";

const ATTEMPT_MS = 10 * 60 * 1000;

// From the address, so only what a workspace's Slack ID looks like.
const teamOf = (team: unknown) =>
  typeof team === 'string' && /^[TE][A-Z0-9]{2,20}$/.test(team)
    ? team
    : undefined;

@PublicPages('app/sign-in')
export class SignInController {
  public constructor(
    private readonly slackSignIn: SlackSignInService,
    private readonly sessions: WebSessionsService,
    private readonly featuresService: WorkspaceFeaturesService,
  ) {}

  @Get()
  public async show(
    @Query('team') team: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const known = teamOf(team);

    // Home's link comes here every time.
    if (await this.isSignedIn(req, known)) {
      return res.redirect(303, '/app');
    }

    const signInPage = messagePage({
      title: 'Sign in',
      body: html`<p>
          See your time off, your hours and who is away. To request or approve,
          use Logbook in Slack.
        </p>
        <p>
          <a
            class="button"
            href="/app/sign-in/slack${known ? `?team=${known}` : ''}"
            >Sign in with Slack</a
          >
        </p>`,
    });

    return res.type('html').send(signInPage);
  }

  @Get('slack')
  public start(@Query('team') team: unknown, @Res() res: Response) {
    const { url, state, nonce } = this.slackSignIn.start(teamOf(team));

    res.cookie(ATTEMPT_COOKIE, `${state}.${nonce}`, {
      ...ATTEMPT_OPTIONS,
      maxAge: ATTEMPT_MS,
    });
    res.redirect(303, url);
  }

  @Get('slack/callback')
  public async finish(
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Query('error') error: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const [expected, nonce] = (readCookie(req, ATTEMPT_COOKIE) ?? '').split(
      '.',
    );

    // One answer a try, whatever it is.
    res.clearCookie(ATTEMPT_COOKIE, ATTEMPT_OPTIONS);

    if (error) {
      return res.redirect(303, '/app/sign-in');
    }

    if (
      typeof code !== 'string' ||
      typeof state !== 'string' ||
      !sameSecret(expected, state)
    ) {
      throw new BadRequestException(SIGN_IN_EXPIRED);
    }

    const user = await this.slackSignIn.finish(code, nonce);
    const token = user && (await this.sessions.create(user));

    // Unknown, inactive or uninstalled: one answer, so that it tells nobody
    // who works where.
    if (!token) {
      return res
        .status(403)
        .type('html')
        .send(
          messagePage({
            title: 'No access',
            body: html`<p>${UNKNOWN_ACCOUNT}</p>
              <p><a href="/app/sign-in">Sign in with another account</a></p>`,
          }),
        );
    }

    setSessionCookie(res, token);

    return res.redirect(303, '/app');
  }

  // In the workspace `team` names, when it names one.
  private async isSignedIn(req: Request, team?: string): Promise<boolean> {
    const token = readCookie(req, SESSION_COOKIE);
    const user = token ? await this.sessions.find(token) : null;

    if (!user || !team) {
      return !!user;
    }

    const { slackId } = await this.featuresService.read(user.slack_team_id);

    return slackId === team;
  }
}
