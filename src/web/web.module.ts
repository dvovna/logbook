import { Module } from '@nestjs/common';
import { WebSessionsRepository } from 'src/web/sessions/web-sessions.repository';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';

// The web pages (/app), beside Slack: a UI of its own over the same domain
// services. It imports nothing of src/slack.
@Module({
  providers: [WebSessionsRepository, WebSessionsService],
})
export class WebModule {}
