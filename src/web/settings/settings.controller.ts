import { Body, Get, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import EnvironmentVariable from '@common/enums/environment-variable.enum';
import { WebAddressService } from '@common/services/web-address.service';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { FORGOTTEN_AFTER_DAYS } from '@modules/slack-teams/workspace-retention.service';
import { WorkspaceFeaturesService } from '@modules/slack-teams/workspace-features.service';
import { UsersService } from '@modules/users/services/users.service';
import { GoogleAccountsService } from 'src/accounts/google-accounts.service';
import { LeavingSlackService } from 'src/accounts/leaving-slack.service';
import { html } from 'src/web/pages/html';
import { messagePage, page, WebPage } from 'src/web/pages/layout';
import { noticeOf, withNotice } from 'src/web/pages/notices';
import { clearSessionCookie } from 'src/web/sessions/session-cookie';
import { settingsPage } from 'src/web/settings/settings.page';
import { Pages } from 'src/web/web-controller.decorator';
import { AdminGuard, SameOriginGuard } from 'src/web/web.guards';

const PATH = '/app/settings';

type Form = Record<string, unknown> | undefined;

const textIn = (form: Form, field: string) => {
  const value = form?.[field];

  return typeof value === 'string' ? value : '';
};

@Pages('app/settings', AdminGuard)
export class SettingsController {
  public constructor(
    private readonly leaving: LeavingSlackService,
    private readonly googleAccounts: GoogleAccountsService,
    private readonly slackTeamsService: SlackTeamsService,
    private readonly usersService: UsersService,
    private readonly featuresService: WorkspaceFeaturesService,
    private readonly address: WebAddressService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  public async show(
    @Query('done') done: unknown,
    @Req() req: Request,
  ): Promise<string> {
    const user = req.user!;
    const slackTeamId = user.slack_team_id;
    const [features, workspace, domains, people] = await Promise.all([
      this.featuresService.read(slackTeamId),
      this.slackTeamsService.findOneWithValidation({ id: slackTeamId }),
      this.googleAccounts.domainsOf(slackTeamId),
      this.usersService.findMany({ slackTeamId }),
    ]);
    const connected = await this.googleAccounts.connectedIds(slackTeamId);

    return page({
      title: 'Settings',
      user,
      features,
      current: WebPage.Settings,
      notice: noticeOf(done),
      body: settingsPage({
        workspaceName: workspace.name,
        googleOn: this.address.googleOn,
        domains,
        // They have to connect an account of a domain, or lose access.
        others: people.filter(
          ({ id, email }) =>
            !connected.has(id) &&
            !domains.includes(email.split('@')[1]?.toLowerCase()),
        ),
        keeps: workspace.keep_without_slack,
        disconnectedAt: workspace.uninstalled_at,
        retentionDays: this.config.getOrThrow<number>(
          EnvironmentVariable.UninstalledDataRetentionDays,
        ),
        forgottenAfterDays: FORGOTTEN_AFTER_DAYS,
      }),
    });
  }

  @Post('google/remove')
  @UseGuards(SameOriginGuard)
  public async removeDomain(
    @Body() form: Form,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.leaving.removeDomain(req.user!, textIn(form, 'domain'));
    res.redirect(303, withNotice(PATH, 'domain-removed'));
  }

  @Post('without-slack')
  @UseGuards(SameOriginGuard)
  public async setKeep(
    @Body() form: Form,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const keep = textIn(form, 'data') === 'keep';

    await this.leaving.setKeep(req.user!, keep);
    res.redirect(303, withNotice(PATH, keep ? 'keeps-data' : 'deletes-data'));
  }

  @Post('disconnect')
  @UseGuards(SameOriginGuard)
  public async disconnect(@Req() req: Request, @Res() res: Response) {
    await this.leaving.disconnectSlack(req.user!);
    res.redirect(303, withNotice(PATH, 'disconnected'));
  }

  @Post('delete')
  @UseGuards(SameOriginGuard)
  public async deleteEverything(
    @Body() form: Form,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.leaving.deleteEverything(req.user!, textIn(form, 'name'));
    clearSessionCookie(res);
    res
      .status(200)
      .type('html')
      .send(
        messagePage({
          title: 'Everything is deleted',
          body: html`<p>
            Logbook keeps nothing of this workspace any more, except in the
            server's backups until those are replaced.
          </p>`,
        }),
      );
  }
}
