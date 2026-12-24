import { createHash, randomBytes } from 'crypto';
import { Injectable } from '@nestjs/common';
import { DAY_MS } from '@common/utils/date.utils';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { WebSessionsRepository } from 'src/web/sessions/web-sessions.repository';

// Counted from the sign-in, not from the last visit: the longest someone who
// may no longer sign in goes on reading.
export const SESSION_MS = 7 * DAY_MS;

const hashOf = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class WebSessionsService {
  public constructor(private readonly repository: WebSessionsRepository) {}

  // The token, for the browser's cookie; null for someone inactive, or in a
  // workspace that uninstalled Logbook. Clears the workspace's expired
  // sessions away.
  public async create(user: IUserViewModel): Promise<string | null> {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();

    await this.repository.deleteMany({
      slack_team_id: user.slack_team_id,
      expires_at: { operator: 'lte', value: new Date(now).toISOString() },
    });

    const started = await this.repository.start({
      tokenHash: hashOf(token),
      userId: user.id,
      slackTeamId: user.slack_team_id,
      now: new Date(now).toISOString(),
      expiresAt: new Date(now + SESSION_MS).toISOString(),
    });

    return started ? token : null;
  }

  public find(token: string): Promise<IUserViewModel | null> {
    return this.repository.findPerson(hashOf(token), new Date().toISOString());
  }

  public end(token: string): Promise<void> {
    return this.repository.end(hashOf(token));
  }

  public async endAll(user: IUserViewModel): Promise<void> {
    await this.repository.deleteMany({
      slack_team_id: user.slack_team_id,
      user_id: user.id,
    });
  }
}
