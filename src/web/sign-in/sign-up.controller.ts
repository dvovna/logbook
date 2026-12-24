import {
  BadRequestException,
  Body,
  Get,
  NotFoundException,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { WebAddressService } from '@common/services/web-address.service';
import { IGoogleAccount } from 'src/accounts/google-accounts.service';
import { SignUpService } from 'src/accounts/sign-up.service';
import { FormBody, formError, refusalOf, textIn } from 'src/web/pages/form';
import { html } from 'src/web/pages/html';
import { messagePage } from 'src/web/pages/layout';
import { setSessionCookie } from 'src/web/sessions/session-cookie';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';
import { SIGN_IN_EXPIRED } from 'src/web/sign-in/oidc';
import { SealedCookies } from 'src/web/sign-in/sealed-cookies';
import { PublicPages } from 'src/web/web-controller.decorator';
import { SameOriginGuard } from 'src/web/web.guards';

// The Google account of someone who starts a workspace.
export const STARTER_COOKIE = '__Host-logbook_start';

const companyPage = (
  { email, domain }: IGoogleAccount,
  { company, name }: { company: string; name: string },
  error: string | null,
) =>
  messagePage({
    title: 'Your company',
    body: html`<p>
        You are ${email} and will be Logbook's admin here. People with an
        account at ${domain} sign in once you add them.
      </p>
      ${formError(error)}
      <form method="post" action="/app/start/company" class="stack">
        <label for="company">Company name</label>
        <input id="company" name="company" required value="${company}" />
        <label for="name">Your name</label>
        <input
          id="name"
          name="name"
          required
          autocomplete="name"
          value="${name}"
        />
        <div><button class="button">Start</button></div>
      </form>`,
  });

@PublicPages('app/start')
export class SignUpController {
  public constructor(
    private readonly signUp: SignUpService,
    private readonly sessions: WebSessionsService,
    private readonly cookies: SealedCookies,
    private readonly address: WebAddressService,
  ) {}

  @Get()
  public show(): string {
    this.assertOn();

    return messagePage({
      title: 'Start without Slack',
      body: html`<p>
          Time off, approvals and hours on the web, for a company with Google
          Workspace. Messages come by email.
        </p>
        <p class="note">
          If your company uses Slack, install Logbook there instead: people then
          come in on their own, and approve in Slack.
        </p>
        <div class="actions">
          <a class="button" href="/app/sign-in/google/start"
            >Start with Google</a
          >
          <a href="/app/sign-in">Sign in</a>
        </div>`,
    });
  }

  @Get('company')
  public async askCompany(@Req() req: Request): Promise<string> {
    const account = this.starterOf(req);

    await this.signUp.assertFree(account.domain);

    return companyPage(account, { company: '', name: '' }, null);
  }

  @Post('company')
  @UseGuards(SameOriginGuard)
  public async start(
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const account = this.starterOf(req);
    const form = {
      company: textIn(body, 'company'),
      name: textIn(body, 'name'),
    };

    try {
      const { userId, slackTeamId } = await this.signUp.start(account, {
        workspaceName: form.company,
        personName: form.name,
      });
      const token = await this.sessions.create({
        id: userId,
        slack_team_id: slackTeamId,
      });

      this.cookies.clear(res, STARTER_COOKIE);
      setSessionCookie(res, token!);
      res.redirect(303, '/app');
    } catch (error) {
      res
        .status(400)
        .type('html')
        .send(companyPage(account, form, refusalOf(error)));
    }
  }

  private starterOf(req: Request): IGoogleAccount {
    this.assertOn();

    const account = this.cookies.read<IGoogleAccount>(req, STARTER_COOKIE);

    if (!account) {
      throw new BadRequestException(SIGN_IN_EXPIRED);
    }

    return account;
  }

  private assertOn() {
    if (!this.address.signUpOn) {
      throw new NotFoundException();
    }
  }
}
