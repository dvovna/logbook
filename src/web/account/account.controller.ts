import { Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { readCookie } from '@common/utils/cookies';
import { WorkspaceFeaturesService } from '@modules/slack-teams/workspace-features.service';
import TeamsService from '@modules/teams/services/teams.service';
import { ROLE_DISPLAY_NAME } from 'src/labels/labels';
import { html } from 'src/web/pages/html';
import { page, WebPage } from 'src/web/pages/layout';
import {
  clearSessionCookie,
  SESSION_COOKIE,
} from 'src/web/sessions/session-cookie';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';
import { Pages } from 'src/web/web-controller.decorator';
import { SameOriginGuard } from 'src/web/web.guards';

@Pages('app')
export class AccountController {
  public constructor(
    private readonly sessions: WebSessionsService,
    private readonly teamsService: TeamsService,
    private readonly featuresService: WorkspaceFeaturesService,
  ) {}

  @Get('account')
  public async show(@Req() req: Request): Promise<string> {
    const user = req.user!;
    const [team, features] = await Promise.all([
      user.team_id
        ? this.teamsService.findOneWithValidation({
            id: user.team_id,
            slackTeamId: user.slack_team_id,
          })
        : null,
      this.featuresService.read(user.slack_team_id),
    ]);

    return page({
      title: 'Account',
      user,
      features,
      current: WebPage.Account,
      body: html`<dl class="facts">
          <dt>Name</dt>
          <dd>${user.name}</dd>
          <dt>Email</dt>
          <dd>${user.email}</dd>
          <dt>Team</dt>
          <dd>${team?.name ?? 'No team'}</dd>
          <dt>Role</dt>
          <dd>${ROLE_DISPLAY_NAME[user.role]}</dd>
        </dl>
        <p class="note">
          Your name and email come from Slack. An admin or HR changes your team
          and role there.
        </p>
        <div class="actions">
          <form method="post" action="/app/sign-out">
            <button class="button">Sign out</button>
          </form>
          <form method="post" action="/app/sign-out-everywhere">
            <button class="button button--quiet">Sign out everywhere</button>
          </form>
        </div>`,
    });
  }

  @Post('sign-out')
  @UseGuards(SameOriginGuard)
  public async signOut(@Req() req: Request, @Res() res: Response) {
    await this.sessions.end(readCookie(req, SESSION_COOKIE)!);
    clearSessionCookie(res);
    res.redirect(303, '/app/sign-in');
  }

  @Post('sign-out-everywhere')
  @UseGuards(SameOriginGuard)
  public async signOutEverywhere(@Req() req: Request, @Res() res: Response) {
    await this.sessions.endAll(req.user!);
    clearSessionCookie(res);
    res.redirect(303, '/app/sign-in');
  }
}
