import { MAX_POLICY_DAYS } from '@modules/vacation-policies/constants/policy-limits';
import { z } from 'zod';
import BaseValuesParser from '@modules/slack/common/parsers/base-values.parser';
import ViewFieldType from '@modules/slack/enums/view-field-type.enum';
import { ISlackView } from '@modules/slack/common/types/slack-interaction-payload.interface';
import { IViewParseResult } from '@modules/slack/common/types/form-parser.types';
import { Injectable } from '@nestjs/common';
import UserRole from '@common/enums/user-role.enum';
import { ISelectedOption } from '@modules/slack/common/utils/parsing-utils';

export const editUserFormSchema = z.object({
  role: z.object({
    value: z.enum(Object.values(UserRole), {
      message: 'Invalid user role',
    }),
    text: z.string(),
  }),
  team_id: z.object({
    value: z.string().min(1, 'Team is required'),
    text: z.string(),
  }),
  contract_start_date: z.string().nullable().optional(),
  carryover_days: z.coerce
    .number()
    .min(0, 'Carryover days cannot be negative')
    .max(MAX_POLICY_DAYS, `Carryover days cannot exceed ${MAX_POLICY_DAYS}`)
    .default(0),
});

// The date and the carryover are undefined on a form that didn't show them
// (time off is turned off), null and 0 when emptied.
export interface IEditUserFormData {
  role: ISelectedOption<UserRole>;
  team_id: ISelectedOption;
  contract_start_date?: string | null;
  carryover_days?: number;
}

@Injectable()
export default class EditUserModalViewValuesParser extends BaseValuesParser<IEditUserFormData> {
  public constructor() {
    super(editUserFormSchema, {
      role: {
        blockId: 'role_block',
        type: ViewFieldType.Select,
      },
      contract_start_date: {
        blockId: 'contract_start_date_block',
        type: ViewFieldType.Date,
      },
      team_id: {
        blockId: 'team_block',
        type: ViewFieldType.Select,
      },
      carryover_days: {
        blockId: 'carryover_days_block',
        type: ViewFieldType.Text,
      },
    });
  }

  // The schema's default reads a carryover that wasn't on the form as 0.
  public parse(view: ISlackView): IViewParseResult<IEditUserFormData> {
    const result = super.parse(view);

    return result.data && !this.blockIdOf('carryover_days', view)
      ? { data: { ...result.data, carryover_days: undefined } }
      : result;
  }
}
