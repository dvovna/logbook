import { Injectable } from '@nestjs/common';
import { AnyBlock } from '@slack/web-api';
import BaseModalView, {
  IActionButtons,
  IBaseModalViewParams,
} from '@modules/slack/common/views/base-modal.view';
import { YesNoValue } from '@modules/slack/common/enums/yes-no-value.enum';
import { toPlainTextOption } from '@modules/slack/common/utils/view.utils';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';

export const RECEIPT_FILES_BLOCK_ID = 'receipt_files_block';

export interface IExportEverythingModalMetadata {
  // People as it was when the form was opened.
  pageMetadata: string;
}

@Injectable()
export class ExportEverythingModalView extends BaseModalView<
  IBaseModalViewParams,
  IExportEverythingModalMetadata
> {
  protected defaultCallbackId = ViewCallbackId.ExportEverythingForm;

  protected getTitleText(): string {
    return 'Export everything';
  }

  protected getActionButtons(): IActionButtons {
    return {
      submit: { type: 'plain_text', text: 'Export' },
      close: { type: 'plain_text', text: 'Cancel' },
    };
  }

  protected getViewBlocks({ errorMessage }: IBaseModalViewParams): AnyBlock[] {
    return [
      {
        type: 'section',
        text: {
          type: 'plain_text',
          text: 'You get a ZIP of spreadsheets with everything in this workspace: people, teams, time off, time entries with rates, billing and receipts. It arrives in your messages with Logbook. It holds personal data, so keep it somewhere safe.',
        },
      },
      {
        type: 'input',
        block_id: RECEIPT_FILES_BLOCK_ID,
        optional: true,
        label: { type: 'plain_text', text: 'Receipts' },
        hint: {
          type: 'plain_text',
          text: 'Photos and PDFs, in parts of about 20 MB.',
        },
        element: {
          type: 'checkboxes',
          action_id: 'receiptFiles',
          options: [
            toPlainTextOption({
              name: 'Include receipt files',
              id: YesNoValue.Yes,
            }),
          ],
        },
      },
      ...(errorMessage ? [this.getGeneralErrorBlock(errorMessage)] : []),
    ];
  }
}
