import { SlackMessagePayloadInterface } from '@modules/slack-communication/types/slack-message-payload.interface';

interface ITextObject {
  type?: string;
  text?: string;
}

interface IBlock {
  type: string;
  text?: ITextObject;
  fields?: ITextObject[];
  elements?: (ITextObject & { elements?: unknown[] })[];
}

const MAX_SUBJECT_LENGTH = 120;

// What a Slack message says, block by block: its words, not its buttons.
const mrkdwnOf = (payload: SlackMessagePayloadInterface): string => {
  if (!('blocks' in payload)) {
    return payload.text;
  }

  return (payload.blocks as unknown as IBlock[])
    .map((block) => {
      if (block.type === 'context') {
        return (block.elements ?? []).map(({ text }) => text ?? '').join(' ');
      }

      return [block.text, ...(block.fields ?? [])]
        .map((part) => part?.text ?? '')
        .filter(Boolean)
        .join('\n');
    })
    .filter(Boolean)
    .join('\n\n');
};

export const mentionedIn = (
  payload: SlackMessagePayloadInterface,
): string[] => [
  ...new Set(
    [...mrkdwnOf(payload).matchAll(/<@([A-Z0-9]+)(?:\|[^>]*)?>/g)].map(
      ([, id]) => id,
    ),
  ),
];

// Where on the web is what a message names by its place in Slack.
const PLACES: [string, string][] = [
  ['Home → 🔔 Reminders', 'Account → Reminders'],
  ['Home → 📤 Submit for Approval', 'My time → Fill in the week'],
  ['✅ Approvals on Logbook’s Home', 'Approvals'],
  ["✅ Approvals on Logbook's Home", 'Approvals'],
  ['✅ Approvals', 'Approvals'],
  ['🕒 My time', 'My time'],
];

// A message as plain text: mentions as names (`names` by Slack ID), links with
// their address, no marks. `<`, `>` and `&` are escaped in Slack's text, so
// what is left of them after that is what people typed.
export const plainTextOf = (
  payload: SlackMessagePayloadInterface,
  names: Map<string, string>,
): string =>
  PLACES.reduce(
    (text, [slack, web]) => text.replaceAll(slack, web),
    mrkdwnOf(payload),
  )
    .replace(
      /<@([A-Z0-9]+)(?:\|[^>]*)?>/g,
      (_match, id: string) => names.get(id) ?? 'someone',
    )
    .replace(/<((?:https?|mailto):[^|>]+)\|([^>]+)>/g, '$2 ($1)')
    .replace(/<((?:https?|mailto):[^|>]+)>/g, '$1')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,:;!?])/gm, '$1$2')
    .replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,:;!?])/gm, '$1$2')
    .replace(/`([^`\n]+)`/g, '$1')
    // :inbox_tray: and the like, which only Slack shows as pictures.
    .replace(/(^|\s):[a-z][a-z0-9_+-]*:(?=\s|$) ?/gm, '$1')
    .replace(/ +$/gm, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();

// The first line, without its emoji.
export const subjectOf = (text: string): string => {
  const line = (text.split('\n').find((each) => each.trim()) ?? '')
    .replace(
      /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s)+/u,
      '',
    )
    .replace(/[\r\n]+/g, ' ')
    .trim();

  return line.length > MAX_SUBJECT_LENGTH
    ? `${line.slice(0, MAX_SUBJECT_LENGTH - 1)}…`
    : line || 'Logbook';
};
