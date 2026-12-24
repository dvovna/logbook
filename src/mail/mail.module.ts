import { Module } from '@nestjs/common';
import { SlackTeamsModule } from '@modules/slack-teams/slack-teams.module';
import { UsersModule } from '@modules/users/users.module';
import { MailDeliveryService } from 'src/mail/mail-delivery.service';
import { MailService } from 'src/mail/mail.service';

@Module({
  imports: [SlackTeamsModule, UsersModule],
  providers: [MailService, MailDeliveryService],
  exports: [MailService, MailDeliveryService],
})
export class MailModule {}
