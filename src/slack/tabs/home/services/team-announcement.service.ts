import { Injectable } from '@nestjs/common';
import { IUserViewModel } from '@modules/users/types/user.interface';
import SlackCommunicationService from '@modules/slack-communication/services/slack-communication.service';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { IWorkspaceFeatures } from '@modules/slack-teams/types/workspace-features.interface';
import {
  showsTime,
  WorkspaceFeaturesService,
} from '@modules/slack/common/services/workspace-features.service';

// What people need to start: where the app is and what they do in it.
export const teamAnnouncementText = (features: IWorkspaceFeatures) => {
  const { timeOff } = features;
  const tracksTime = showsTime(features);
  const uses = [timeOff && 'time off', tracksTime && 'time tracking'].filter(
    Boolean,
  );

  return [
    `Hi everyone! We now use *Logbook* in Slack for ${uses.join(' and ')}.`,
    `• Find *Logbook* under *Apps* in the Slack sidebar and open its *Home* tab: it shows ${timeOff ? 'your balance and your requests' : 'your hours'}.`,
    ...(timeOff
      ? [
          '• To request time off, click *🌴 Request time off* there, or type `/vacations request` in any channel.',
        ]
      : []),
    ...(tracksTime
      ? ['• To log your hours, click *➕ Log Time* there, or type `/log`.']
      : []),
    timeOff
      ? "• Requests go to your team's approvers, and Logbook messages you when they're decided."
      : "• Submitted hours go to your team's approvers, and Logbook messages you if any are rejected.",
  ].join('\n');
};

// The setup checklist's last step: the person gets a message for the team
// in their DM, ready to copy into a channel, and the step is done. Posting
// for them would need a channel and its scopes; they know where people read.
@Injectable()
export class TeamAnnouncementService {
  public constructor(
    private readonly slackCommunicationService: SlackCommunicationService,
    private readonly slackTeamsService: SlackTeamsService,
    private readonly workspaceFeaturesService: WorkspaceFeaturesService,
  ) {}

  public async send(user: IUserViewModel): Promise<void> {
    const features = await this.workspaceFeaturesService.read(
      user.slack_team_id,
    );

    await this.slackCommunicationService.postMessage(
      user.slack_id,
      {
        text: [
          'Copy this into a channel everyone reads, e.g. #general:',
          '',
          teamAnnouncementText(features),
        ].join('\n'),
      },
      user.slack_team_id,
    );
    await this.slackTeamsService.markTeamTold(user.slack_team_id);
  }
}
