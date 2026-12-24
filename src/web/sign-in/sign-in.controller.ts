import { BadRequestException, Get, Query, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { WebAddressService } from '@common/services/web-address.service';
import { readCookie } from '@common/utils/cookies';
import { html } from 'src/web/pages/html';
import { messagePage } from 'src/web/pages/layout';
import {
  SESSION_COOKIE,
  setSessionCookie,
} from 'src/web/sessions/session-cookie';
import { WorkspaceFeaturesService } from '@modules/slack-teams/workspace-features.service';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';
import {
  rememberAttempt,
  SIGN_IN_EXPIRED,
  takeAttempt,
} from 'src/web/sign-in/oidc';
import { SlackSignInService } from 'src/web/sign-in/slack-sign-in.service';
import { refuseUnknown } from 'src/web/sign-in/unknown-account';
import { PublicPages } from 'src/web/web-controller.decorator';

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
    private readonly address: WebAddressService,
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
      body: html`<p>Your time off, your hours and who is away.</p>
        <div class="providers">
          <a
            class="button button--quiet"
            href="/app/sign-in/slack${known ? `?team=${known}` : ''}"
            ><img src="/slack.svg" alt="" width="20" height="20" />Sign in with
            Slack</a
          >
          ${
            this.address.googleOn &&
            html`<a class="button button--quiet" href="/app/sign-in/google"
              ><img src="/google.svg" alt="" width="20" height="20" />Sign in
              with Google</a
            >`
          }
        </div>
        ${
          this.address.signUpOn &&
          html`<p>
            <a href="/app/start">Start without Slack</a>, if your company is new
            here.
          </p>`
        }`,
    });

    return res.type('html').send(signInPage);
  }

  @Get('slack')
  public start(@Query('team') team: unknown, @Res() res: Response) {
    const { url, state, nonce } = this.slackSignIn.start(teamOf(team));

    rememberAttempt(res, { state, nonce });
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
    const attempt = takeAttempt(req, res, state);

    if (error) {
      return res.redirect(303, '/app/sign-in');
    }

    if (!attempt || typeof code !== 'string') {
      throw new BadRequestException(SIGN_IN_EXPIRED);
    }

    const user = await this.slackSignIn.finish(code, attempt.nonce);
    const token = user && (await this.sessions.create(user));

    if (!token) {
      return refuseUnknown(res);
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
