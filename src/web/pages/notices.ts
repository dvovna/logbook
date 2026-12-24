// What a page says after a form, by the name its redirect gives: the address
// is anybody's to write, so it never holds the text itself.
const NOTICES = {
  'domain-removed': 'The domain is removed.',
  'keeps-data':
    'Removing Logbook from Slack now keeps everything. Every admin gets a message about it.',
  'deletes-data':
    'Removing Logbook from Slack now deletes the data after a while. Every admin gets a message about it.',
  disconnected: 'Slack is disconnected. Everything stays here.',
  deactivated: 'Deactivated. They are signed out everywhere.',
  activated: 'Active again.',
  'made-admin': 'They are an admin now.',
  'no-longer-admin': 'They are no longer an admin.',
} as const;

export type NoticeName = keyof typeof NOTICES;

export const noticeOf = (name: unknown): string | null =>
  typeof name === 'string' && Object.keys(NOTICES).includes(name)
    ? NOTICES[name as NoticeName]
    : null;

export const withNotice = (path: string, name: NoticeName) =>
  `${path}?done=${name}`;
