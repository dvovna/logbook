import { Injectable } from '@nestjs/common';
import { AnyBlock } from '@slack/web-api';
import { TabId } from '@modules/slack/common/enums/tab-id.enum';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import BaseModalView, {
  IActionButtons,
  IBaseModalViewParams,
} from '@modules/slack/common/views/base-modal.view';

interface IGetViewParams extends IBaseModalViewParams {
  enable: boolean;
  // Why it can't be turned off now: said instead of the question.
  refusal?: string;
}

export interface ITimeOffSwitchModalViewMetadata {
  enable: boolean;
  openedFrom: TabId.Projects | TabId.Home;
  pageMetadata: string;
}

const TURNS_OFF = [
  "People won't see or request time off, and /vacations stops working.",
  'Nothing is deleted: policies, balances and past requests come back when you turn it on again. Time off that is already approved still counts: its days still show who is away.',
].join('\n');
const TURNS_ON =
  'People can request time off again. Policies, balances and past requests are as they were.';

// Turning time off on or off for the workspace, for an admin to confirm.
@Injectable()
export class TimeOffSwitchModalView extends BaseModalView<
  IGetViewParams,
  ITimeOffSwitchModalViewMetadata
> {
  protected defaultCallbackId = ViewCallbackId.TimeOffSwitchForm;

  protected getTitleText({ enable }: IGetViewParams): string {
    return enable ? 'Turn on time off' : 'Turn off time off';
  }

  protected getActionButtons({
    enable,
    refusal,
  }: IGetViewParams): IActionButtons {
    return refusal
      ? { close: { type: 'plain_text', text: 'Close' } }
      : {
          submit: { type: 'plain_text', text: enable ? 'Turn on' : 'Turn off' },
          close: { type: 'plain_text', text: 'Cancel' },
        };
  }

  protected getViewBlocks({
    enable,
    refusal,
    errorMessage,
  }: IGetViewParams): AnyBlock[] {
    return [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: refusal ?? (enable ? TURNS_ON : TURNS_OFF),
        },
      },
      ...(errorMessage && !refusal
        ? [this.getGeneralErrorBlock(errorMessage)]
        : []),
    ];
  }
}
