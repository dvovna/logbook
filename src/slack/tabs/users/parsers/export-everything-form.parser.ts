import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import BaseValuesParser from '@modules/slack/common/parsers/base-values.parser';
import ViewFieldType from '@modules/slack/enums/view-field-type.enum';
import { RECEIPT_FILES_BLOCK_ID } from '@modules/slack/tabs/users/views/export-everything-modal.view';

const exportEverythingSchema = z.object({
  receiptFiles: z
    .array(z.object({ value: z.string(), text: z.string() }))
    .default([]),
});

export type IExportEverythingFormData = z.infer<typeof exportEverythingSchema>;

@Injectable()
export class ExportEverythingFormParser extends BaseValuesParser<IExportEverythingFormData> {
  public constructor() {
    super(exportEverythingSchema, {
      receiptFiles: {
        blockId: RECEIPT_FILES_BLOCK_ID,
        type: ViewFieldType.Checkboxes,
      },
    });
  }
}
