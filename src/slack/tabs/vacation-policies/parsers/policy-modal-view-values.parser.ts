import { Accrual } from '@modules/vacation-policies/enums/accrual.enum';
import { MAX_POLICY_DAYS } from '@modules/vacation-policies/constants/policy-limits';
import { z } from 'zod';
import BaseValuesParser from '@modules/slack/common/parsers/base-values.parser';
import ViewFieldType from '@modules/slack/enums/view-field-type.enum';
import { Injectable } from '@nestjs/common';

export const MAX_POLICY_NAME_LENGTH = 50;

const policyFormSchema = z
  .object({
    name: z
      .string()
      .min(1, 'Policy name is required')
      .max(
        MAX_POLICY_NAME_LENGTH,
        `Policy name must be at most ${MAX_POLICY_NAME_LENGTH} characters`,
      ),
    vacation_days: z.coerce
      .number()
      .min(0, 'Calendar days cannot be negative')
      .max(MAX_POLICY_DAYS, `Calendar days cannot exceed ${MAX_POLICY_DAYS}`)
      .default(0),
    working_days: z.coerce
      .number()
      .min(1, 'Working days must be at least 1')
      .max(MAX_POLICY_DAYS, `Working days cannot exceed ${MAX_POLICY_DAYS}`)
      .default(0),
    carryover_days: z.coerce
      .number()
      .min(0, 'Carryover days cannot be negative')
      .max(MAX_POLICY_DAYS, `Carryover days cannot exceed ${MAX_POLICY_DAYS}`)
      .default(0),
    bonus_days: z.coerce
      .number()
      .min(0, 'Bonus days cannot be negative')
      .max(MAX_POLICY_DAYS, `Bonus days cannot exceed ${MAX_POLICY_DAYS}`)
      .default(0),
    accrual: z
      .object({ value: z.nativeEnum(Accrual) })
      .optional()
      .transform((option) => option?.value ?? Accrual.Yearly),
  })
  .refine((data) => data.working_days <= data.vacation_days, {
    message: 'Working days cannot exceed calendar vacation days',
    path: ['working_days'],
  });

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
