import { z } from 'zod';
import { MAX_DESCRIPTION_LENGTH } from '@common/constants/text-limits';
import { MAX_TEAM_NAME_LENGTH } from '@modules/teams/constants/team-limits';

// What people type into a team's form, in Slack or on the web.
export const teamFields = {
  name: z
    .string()
    .min(1, 'Team name is required')
    .max(
      MAX_TEAM_NAME_LENGTH,
      `Team name must be at most ${MAX_TEAM_NAME_LENGTH} characters`,
    ),
  description: z
    .string()
    .max(
      MAX_DESCRIPTION_LENGTH,
      `Description must be at most ${MAX_DESCRIPTION_LENGTH} characters`,
    )
    .optional(),
};
