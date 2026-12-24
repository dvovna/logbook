import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import EnvironmentVariable from '@common/enums/environment-variable.enum';

// Whether this server has the web pages on (WEB_ENABLED), and where they are:
// on the domain Slack reaches the app on, which SLACK_REDIRECT_URI names.
@Injectable()
export class WebAddressService {
  public constructor(private readonly config: ConfigService) {}

  public get enabled(): boolean {
    return this.config.get<boolean>(EnvironmentVariable.WebEnabled) ?? false;
  }

  public get origin(): string {
    return new URL(
      this.config.getOrThrow<string>(EnvironmentVariable.SlackRedirectUri),
    ).origin;
  }

  // Where a person of the workspace (its Slack ID) signs in.
  public signInUrl(workspaceSlackId: string): string {
    return `${this.origin}/app/sign-in?${new URLSearchParams({ team: workspaceSlackId }).toString()}`;
  }
}
