import { z } from 'zod';
import { MAX_DESCRIPTION_LENGTH } from '@common/constants/text-limits';

const MAX_PROJECT_NAME_LENGTH = 50;

// What people type into a project's form, in Slack or on the web.
export const projectFields = {
  name: z
    .string()
    .min(1, 'Project name is required')
    .max(
      MAX_PROJECT_NAME_LENGTH,
      `Project name must be at most ${MAX_PROJECT_NAME_LENGTH} characters`,
    ),
  description: z
    .string()
    .max(
      MAX_DESCRIPTION_LENGTH,
      `Description must be at most ${MAX_DESCRIPTION_LENGTH} characters`,
    )
    .optional(),
};
