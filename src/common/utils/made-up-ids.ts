import { randomUUID } from 'crypto';

const madeUp = (prefix: string) =>
  `${prefix}${randomUUID().replaceAll('-', '').toUpperCase()}`;

// Workspaces and people are known by their Slack IDs everywhere; those that
// were never in Slack get IDs of the same kind. Slack's own start with T and E
// for a workspace, and with U and W for a person.
export const madeUpWorkspaceId = () => madeUp('W');

export const madeUpPersonId = () => madeUp('P');

export const isMadeUpPersonId = (slackId: string) =>
  /^P[\dA-F]{32}$/.test(slackId);
