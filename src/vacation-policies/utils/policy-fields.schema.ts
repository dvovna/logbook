import { z } from 'zod';
import { MAX_POLICY_DAYS } from '@modules/vacation-policies/constants/policy-limits';

export const MAX_POLICY_NAME_LENGTH = 50;

// What people type into a policy's form, in Slack or on the web.
export const policyFields = {
  name: z
    .string()
    .min(1, 'Policy name is required')
    .max(
      MAX_POLICY_NAME_LENGTH,
      `Policy name must be at most ${MAX_POLICY_NAME_LENGTH} characters`,
    ),
  vacation_days: z.coerce
    .number('Calendar days must be a number')
    .int('Calendar days must be a whole number')
    .min(0, 'Calendar days cannot be negative')
    .max(MAX_POLICY_DAYS, `Calendar days cannot exceed ${MAX_POLICY_DAYS}`)
    .default(0),
  working_days: z.coerce
    .number('Working days must be a number')
    .int('Working days must be a whole number')
    .min(1, 'Working days must be at least 1')
    .max(MAX_POLICY_DAYS, `Working days cannot exceed ${MAX_POLICY_DAYS}`)
    .default(0),
  carryover_days: z.coerce
    .number('Carryover days must be a number')
    .int('Carryover days must be a whole number')
    .min(0, 'Carryover days cannot be negative')
    .max(MAX_POLICY_DAYS, `Carryover days cannot exceed ${MAX_POLICY_DAYS}`)
    .default(0),
  bonus_days: z.coerce
    .number('Bonus days must be a number')
    .int('Bonus days must be a whole number')
    .min(0, 'Bonus days cannot be negative')
    .max(MAX_POLICY_DAYS, `Bonus days cannot exceed ${MAX_POLICY_DAYS}`)
    .default(0),
};

export const workingDaysFit = (days: {
  working_days: number;
  vacation_days: number;
}) => days.working_days <= days.vacation_days;

export const WORKING_DAYS_DONT_FIT = {
  message: 'Working days cannot exceed calendar vacation days',
  path: ['working_days'],
};
