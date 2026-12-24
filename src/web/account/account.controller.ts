import {
  BadRequestException,
  Body,
  Get,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { readCookie } from '@common/utils/cookies';
import { FrameService } from 'src/web/pages/frame.service';
import TeamsService from '@modules/teams/services/teams.service';
import { ROLE_DISPLAY_NAME, TIME_REMINDER_LABELS } from 'src/labels/labels';
import { WebAddressService } from '@common/services/web-address.service';
import { GoogleAccountsService } from 'src/accounts/google-accounts.service';
import { FormBody, textIn } from 'src/web/pages/form';
import { noticeOf, withNotice } from 'src/web/pages/notices';
import { UsersService } from '@modules/users/services/users.service';
import { TimeReminder } from '@modules/users/enums/time-reminder.enum';
import { html } from 'src/web/pages/html';
import { page, WebPage } from 'src/web/pages/layout';
import {
  clearSessionCookie,
  SESSION_COOKIE,
} from 'src/web/sessions/session-cookie';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';
import { Pages } from 'src/web/web-controller.decorator';
import { SameOriginGuard } from 'src/web/web.guards';

const googleSection = (
  domains: string[],
  connected: boolean,
  withoutSlack: boolean,
) =>
  html`<h2>Google</h2>
    ${
      connected
        ? html`<p>You can sign in with your Google account.</p>
            ${
              !withoutSlack &&
              html`<form method="post" action="/app/account/google/disconnect">
                <button class="button button--quiet">Disconnect Google</button>
              </form>`
            }`
        : html`<p>
              Sign in with Google too, with your account at
              ${domains.join(', ')}.
            </p>
            <p>
              <a class="button button--quiet" href="/app/sign-in/google/connect"
                >Connect Google</a
              >
            </p>`
    }`;

const remindersSection = (chosen: TimeReminder) =>
  html`<h2>Reminders</h2>
    <form method="post" action="/app/account/reminders" class="stack">
      <label for="reminder"
        >Of time you haven't sent, and of what waits for your approval</label
      >
      <select id="reminder" name="reminder">
        ${Object.entries(TIME_REMINDER_LABELS).map(
          ([each, label]) =>
            html`<option
              value="${each}"
              ${each === (chosen as string) && html`selected`}
            >
              ${label}
            </option>`,
        )}
      </select>
      <div><button class="button button--quiet">Save</button></div>
    </form>`;

@Pages('app')
export class AccountController {
  public constructor(
    private readonly sessions: WebSessionsService,
    private readonly teamsService: TeamsService,
    private readonly usersService: UsersService,
    private readonly frame: FrameService,
    private readonly googleAccounts: GoogleAccountsService,
    private readonly address: WebAddressService,
  ) {}

  @Get('account')
  public async show(
    @Query('done') done: unknown,
    @Req() req: Request,
  ): Promise<string> {
    const user = req.user!;
    const [team, features, domains, hasGoogle] = await Promise.all([
      user.team_id
        ? this.teamsService.findOneWithValidation({
            id: user.team_id,
            slackTeamId: user.slack_team_id,
          })
        : null,
      this.frame.read(user),
      this.address.googleOn
        ? this.googleAccounts.domainsOf(user.slack_team_id)
        : [],
      this.googleAccounts.isConnected(user),
    ]);

    return page({
      title: 'Account',
      user,
      features,
      current: WebPage.Account,
      notice: noticeOf(done),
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
        ${
          !features.withoutSlack &&
          html`<p class="note">
            Your name and email come from Slack. An admin or HR changes your
            team and role there.
          </p>`
        }
        ${remindersSection(user.time_reminder)}
        ${
          domains.length > 0 &&
          googleSection(domains, hasGoogle, !!features.withoutSlack)
        }
        <h2>This browser</h2>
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

  @Post('account/reminders')
  @UseGuards(SameOriginGuard)
  public async setReminder(
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const reminder = Object.values(TimeReminder).find(
      (each) => (each as string) === textIn(body, 'reminder'),
    );

    if (!reminder) {
      throw new BadRequestException('Choose how often.');
    }

    await this.usersService.setTimeReminder(req.user!, reminder);
    res.redirect(303, withNotice('/app/account', 'reminders-saved'));
  }

  // Not without Slack: it is then the only way in.
  @Post('account/google/disconnect')
  @UseGuards(SameOriginGuard)
  public async disconnectGoogle(@Req() req: Request, @Res() res: Response) {
    const user = req.user!;
    const { withoutSlack } = await this.frame.read(user);

    if (withoutSlack) {
      throw new BadRequestException(
        'Google is the only way to sign in while Slack is disconnected.',
      );
    }

    await this.googleAccounts.disconnect(user);
    res.redirect(303, '/app/account');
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
