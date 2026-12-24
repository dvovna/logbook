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

  // Whether people can sign in with Google on this server.
  public get googleOn(): boolean {
    return (
      this.enabled &&
      !!this.config.get<string>(EnvironmentVariable.GoogleClientId) &&
      !!this.config.get<string>(EnvironmentVariable.GoogleClientSecret)
    );
  }

  // Whether a company may start here without Slack.
  public get signUpOn(): boolean {
    return (
      this.googleOn && !!this.config.get<boolean>(EnvironmentVariable.WebSignUp)
    );
  }

  public get origin(): string {
    return new URL(
      this.config.getOrThrow<string>(EnvironmentVariable.SlackRedirectUri),
    ).origin;
  }

  // Where people sign in, to the workspace with that Slack ID when it is
  // known: Slack then doesn't ask which.
  public signInUrl(workspaceSlackId?: string): string {
    return `${this.origin}/app/sign-in${workspaceSlackId ? `?team=${workspaceSlackId}` : ''}`;
  }
}
