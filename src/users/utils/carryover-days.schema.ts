import { z } from 'zod';
import { MAX_POLICY_DAYS } from '@modules/vacation-policies/constants/policy-limits';

// A person's entered carryover, in Slack or on the web.
export const carryoverDaysSchema = z.coerce
  .number('Carryover days must be a number')
  .int('Carryover days must be a whole number')
  .min(0, 'Carryover days cannot be negative')
  .max(MAX_POLICY_DAYS, `Carryover days cannot exceed ${MAX_POLICY_DAYS}`)
  .default(0);
