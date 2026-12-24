import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  USER_ACCESS_CHANGED,
  UserAccessChangedEvent,
} from '@modules/users/events/users.events';
import { WebSessionsRepository } from 'src/web/sessions/web-sessions.repository';

// Whoever is deactivated, in Slack, on the web or by a deleted Slack account,
// signs in anew when they are active again: in the change's transaction.
@Injectable()
export class SessionAccessService {
  public constructor(private readonly repository: WebSessionsRepository) {}

  @OnEvent(USER_ACCESS_CHANGED, { suppressErrors: false })
  public async handleAccessChanged({
    userId,
    slackTeamId,
  }: UserAccessChangedEvent) {
    await this.repository.endOfInactive(userId, slackTeamId);
  }
}
