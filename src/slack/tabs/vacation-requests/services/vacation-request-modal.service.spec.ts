import { Logger } from '@nestjs/common';
import UserRole from '@common/enums/user-role.enum';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { VacationRequestModalService } from '@modules/slack/tabs/vacation-requests/services/vacation-request-modal.service';
import { VacationRequestFormModalView } from '@modules/slack/tabs/vacation-requests/views/vacation-request-form-modal.view';

describe('VacationRequestModalService', () => {
  const user = {
    id: 'user-1',
    slack_id: 'U1',
    slack_team_id: 'ws',
    role: UserRole.Member,
  } as IUserViewModel;

  it('opens the form without its intro when reading it fails', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const service = new VacationRequestModalService(
      new VacationRequestFormModalView(),
      {} as never,
      {
        getCurrentVacationPeriodUsage: jest
          .fn()
          .mockRejectedValue(new Error('down')),
      } as never,
      { previewApprovers: jest.fn().mockResolvedValue([]) } as never,
    );

    const view = await service.getModal({
      user,
      callbackId: ViewCallbackId.UserVacationRequest,
    });

    expect(
      (view.blocks as { block_id?: string }[]).map(({ block_id }) => block_id),
    ).toContain('start_date_block');
  });
});
