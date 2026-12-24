import { Accrual } from '@modules/vacation-policies/enums/accrual.enum';
import {
  policyFields,
  WORKING_DAYS_DONT_FIT,
  workingDaysFit,
} from '@modules/vacation-policies/utils/policy-fields.schema';
import { z } from 'zod';
import BaseValuesParser from '@modules/slack/common/parsers/base-values.parser';
import ViewFieldType from '@modules/slack/enums/view-field-type.enum';
import { Injectable } from '@nestjs/common';

const policyFormSchema = z
  .object({
    ...policyFields,
    accrual: z
      .object({ value: z.nativeEnum(Accrual) })
      .optional()
      .transform((option) => option?.value ?? Accrual.Yearly),
  })
  .refine(workingDaysFit, WORKING_DAYS_DONT_FIT);

export interface IVacationPolicyFormData {
  name: string;
  vacation_days: number;
  working_days: number;
  carryover_days: number;
  bonus_days: number;
  accrual: Accrual;
}

@Injectable()
export default class PolicyModalViewValuesParser extends BaseValuesParser<IVacationPolicyFormData> {
  public constructor() {
    super(policyFormSchema, {
      name: {
        blockId: 'name_block',
        type: ViewFieldType.Text,
      },
      vacation_days: {
        blockId: 'vacation_days_block',
        type: ViewFieldType.Text,
      },
      working_days: {
        blockId: 'working_days_block',
        type: ViewFieldType.Text,
      },
      bonus_days: {
        blockId: 'bonus_days_block',
        type: ViewFieldType.Text,
      },
      carryover_days: {
        blockId: 'carryover_days_block',
        type: ViewFieldType.Text,
      },
      accrual: {
        blockId: 'accrual_block',
        type: ViewFieldType.RadioButtons,
      },
    });
  }
}
