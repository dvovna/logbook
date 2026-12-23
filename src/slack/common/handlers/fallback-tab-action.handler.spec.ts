import { FallbackTabActionHandler } from '@modules/slack/common/handlers/fallback-tab-action.handler';
import {
  TabId,
  TabNavigationService,
} from '@modules/slack/common/services/tab-navigation.service';
import { FallbackTabViewActionId } from '@modules/slack/common/views/fallback-tab.view';
import { ISlackBlockActionPayload } from '@modules/slack/common/types/slack-interaction-payload.interface';
import { IUserViewModel } from '@modules/users/types/user.interface';

describe('FallbackTabActionHandler', () => {
  const user = { id: 'user-1' } as IUserViewModel;

  // The value comes from the client.
  it.each([
    [TabId.Reports, TabId.Reports],
    ['users.approvers_changed', TabId.Home],
  ])('Try Again with %s opens %s', async (value, opened) => {
    const navigate = jest.fn();
    const handler = new FallbackTabActionHandler({
      navigate,
    } as unknown as TabNavigationService);
    const action = {
      type: 'button',
      action_id: FallbackTabViewActionId.Retry,
      value: `${FallbackTabViewActionId.Retry}:${value}`,
    };

    await handler.handle(
      { actions: [action] } as unknown as ISlackBlockActionPayload,
      user,
    );

    expect(navigate).toHaveBeenCalledWith(opened, { user });
  });
});
