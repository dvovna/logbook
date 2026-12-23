import { Logger } from '@nestjs/common';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import {
  showsTime,
  WorkspaceFeaturesService,
} from '@modules/slack/common/services/workspace-features.service';

describe('WorkspaceFeaturesService', () => {
  it('shows everything when the read fails', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const service = new WorkspaceFeaturesService({
      readFeatures: jest.fn().mockRejectedValue(new Error('timeout')),
    } as unknown as SlackTeamsService);

    expect(await service.read('slack-team-1')).toEqual({
      hasProjects: true,
      timeOff: true,
    });
  });

  it.each([
    [{ hasProjects: false, timeOff: true }, false],
    [{ hasProjects: true, timeOff: true }, true],
    [{ hasProjects: false, timeOff: false }, true],
  ])('of %j shows the screens about time: %s', (features, shown) => {
    expect(showsTime(features)).toBe(shown);
  });
});
