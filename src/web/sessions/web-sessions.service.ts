import { createHash, randomBytes } from 'crypto';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { runPeriodically } from '@common/utils/periodic.utils';
import { DAY_MS } from '@common/utils/date.utils';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { WebSessionsRepository } from 'src/web/sessions/web-sessions.repository';

// Counted from the sign-in, not from the last visit: the longest someone who
// may no longer sign in goes on reading.
export const SESSION_MS = 7 * DAY_MS;

const DELETE_EVERY_MS = 60 * 60_000;
const FIRST_DELETE_AFTER_MS = 5 * 60_000;

const hashOf = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class WebSessionsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebSessionsService.name);

  private stopTimers?: () => void;

  public constructor(
    private readonly repository: WebSessionsRepository,
    private readonly slackTeamsService: SlackTeamsService,
  ) {}

  // The token, for the browser's cookie; null for someone inactive, or in a
  // workspace that uninstalled Logbook.
  public async create(
    user: Pick<IUserViewModel, 'id' | 'slack_team_id'>,
  ): Promise<string | null> {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();

    const started = await this.repository.start({
      tokenHash: hashOf(token),
      userId: user.id,
      slackTeamId: user.slack_team_id,
      now: new Date(now).toISOString(),
      expiresAt: new Date(now + SESSION_MS).toISOString(),
    });

    if (!started) {
      return null;
    }

    await this.slackTeamsService.seenOnWeb(user.slack_team_id);

    return token;
  }

  public onModuleInit() {
    this.stopTimers = runPeriodically(() => this.deleteExpired(), {
      firstAfterMs: FIRST_DELETE_AFTER_MS,
      everyMs: DELETE_EVERY_MS,
      logger: this.logger,
      failure: 'Could not delete expired web sessions',
    });
  }

  public onModuleDestroy() {
    this.stopTimers?.();
  }

  public deleteExpired(): Promise<void> {
    return this.repository.deleteExpired(new Date().toISOString());
  }

  public find(token: string): Promise<IUserViewModel | null> {
    return this.repository.findPerson(hashOf(token), new Date().toISOString());
  }

  public end(token: string): Promise<void> {
    return this.repository.end(hashOf(token));
  }

  public async endAll(
    user: Pick<IUserViewModel, 'id' | 'slack_team_id'>,
  ): Promise<void> {
    await this.repository.deleteMany({
      slack_team_id: user.slack_team_id,
      user_id: user.id,
    });
  }
}
