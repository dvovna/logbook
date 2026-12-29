import { Request, Response } from 'express';
import { readCookie } from '@common/utils/cookies';

// What a page says after a form, by the name its redirect gives: the address
// is anybody's to write, so it never holds the text itself.
const NOTICES = {
  'domain-removed': 'The domain is removed.',
  'keeps-data':
    'Removing Logbook from Slack now keeps everything. Every admin gets a message about it.',
  'deletes-data':
    'Removing Logbook from Slack now deletes the data after a while. Every admin gets a message about it.',
  requested:
    'Your request is sent. You get a message when it is decided, and the answer is shown here.',
  canceled: 'Your time off is canceled.',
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
  'nothing-imported':
    'The calendar has no public holidays for this country and year.',
  archived: 'Archived. Time logged on it stays.',
  restored: 'Active again.',
} as const;

export type NoticeName = keyof typeof NOTICES;

// Whom or what it is about: names don't belong in an address, so a cookie
// takes them to the next page, with the notice they are for.
const SUBJECT_COOKIE = '__Host-logbook-notice';
const SUBJECT_LIFETIME_MS = 30_000;
const MAX_SUBJECT_LENGTH = 200;

export const nameSubject = (
  res: Response,
  name: NoticeName,
  subject: string | null | undefined,
) => {
  res.cookie(
    SUBJECT_COOKIE,
    // Encoded by Express.
    JSON.stringify([name, (subject ?? '').slice(0, MAX_SUBJECT_LENGTH)]),
    {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SUBJECT_LIFETIME_MS,
    },
  );
};

const subjectOf = (req: Request, name: string): string => {
  try {
    const [about, subject] = JSON.parse(
      decodeURIComponent(readCookie(req, SUBJECT_COOKIE) ?? ''),
    ) as [unknown, unknown];

    return about === name && typeof subject === 'string' ? subject : '';
  } catch {
    return '';
  }
};

export const noticeOf = (name: unknown, req?: Request): string | null => {
  if (typeof name !== 'string' || !Object.keys(NOTICES).includes(name)) {
    return null;
  }

  const text = NOTICES[name as NoticeName];
  const subject = req && subjectOf(req, name);

  return subject
    ? `${subject}: ${text[0].toLowerCase()}${text.slice(1)}`
    : text;
};

// `place`: where in the page to come back to.
export const withNotice = (path: string, name: NoticeName, place?: string) =>
  `${path}${path.includes('?') ? '&' : '?'}done=${name}${place ? `#${place}` : ''}`;
