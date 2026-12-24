import { z } from 'zod';

const MAX_HOURS = 24;

// Hours typed into a form, in Slack or on the web, "1,5" as well as "1.5": Log Time's field and the
// timesheet's cells.
export const hoursSchema = z
  .string()
  .transform((val) => val.trim().replace(',', '.'))
  .refine(
    (val) => {
      const num = Number(val);

      return !isNaN(num) && num > 0 && num <= MAX_HOURS;
    },
    {
      message: `Hours must be a number between 0 and ${MAX_HOURS}`,
    },
  )
  // Next to the field rather than as a general error after saving. Not a
  // number at all is the check above's to report.
  .refine((val) => isNaN(Number(val)) || Number.isInteger(Number(val) * 4), {
    message: 'Use 15-minute steps: 0.25, 0.5, 0.75, 1…',
  })
  .transform((val) => Number(val));

// A cell's hours as minutes. Empty or 0 is no time (null); anything else
// takes Log Time's rules and messages.
export const parseCellHours = (
  value: string | null | undefined,
): { minutes: number | null } | { error: string } => {
  const hours = (value ?? '').trim().replace(',', '.');

  if (!hours || Number(hours) === 0) {
    return { minutes: null };
  }

  const parsed = hoursSchema.safeParse(value);

  return parsed.success
    ? { minutes: Math.round(parsed.data * 60) }
    : { error: parsed.error.issues[0].message };
};
