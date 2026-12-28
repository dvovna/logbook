// What a page says after a form, by the name its redirect gives: the address
// is anybody's to write, so it never holds the text itself.
const NOTICES = {
  'domain-removed': 'The domain is removed.',
  'keeps-data':
    'Removing Logbook from Slack now keeps everything. Every admin gets a message about it.',
  'deletes-data':
    'Removing Logbook from Slack now deletes the data after a while. Every admin gets a message about it.',
  requested:
    'Your request is sent. You hear of the decision; it shows here too.',
  canceled: 'Your request is canceled.',
  'week-saved': 'Your week is saved.',
  'week-submitted': 'Your week is saved and sent for approval.',
  'nothing-submitted': 'There is no time to send for approval in this week.',
  'reminders-saved': 'Saved.',
  approved: 'Approved.',
  rejected: 'Rejected. They get a message about it.',
  'decided-already':
    'Someone else decided it first, or it was changed or canceled meanwhile.',
  'decided-later': 'Not decided yet: it is tried again in a few minutes.',
  disconnected: 'Slack is disconnected. Everything stays here.',
  'disconnected-here':
    'Slack is disconnected here, and everything stays. Slack didn’t confirm it, though: if Logbook is still in your Slack, remove it there.',
  'google-disconnected':
    'Their Google account is disconnected and they are signed out. The next one they sign in with, with this email, is theirs.',
  deactivated: 'Deactivated. They are signed out everywhere.',
  activated: 'Active again.',
  saved: 'Saved.',
  added:
    'Added. Tell them to sign in with Google: nobody gets an email about it.',
  created: 'Created.',
  imported: 'The public holidays are imported.',
  archived: 'Archived. Time logged on it stays.',
  restored: 'Active again.',
} as const;

export type NoticeName = keyof typeof NOTICES;

export const noticeOf = (name: unknown): string | null =>
  typeof name === 'string' && Object.keys(NOTICES).includes(name)
    ? NOTICES[name as NoticeName]
    : null;

// `place`: where in the page to come back to.
export const withNotice = (path: string, name: NoticeName, place?: string) =>
  `${path}?done=${name}${place ? `#${place}` : ''}`;
