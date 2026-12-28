import { z } from 'zod';
import { ValidationError } from '@common/errors/validation.error';
import { ConcurrencyLimit } from '@common/utils/concurrency-limit';
import { isRefusal } from '@common/errors/refusals';
import { html } from 'src/web/pages/html';

// What a form sent: text by field name.
export type FormBody = Record<string, unknown> | undefined;

export const textIn = (form: FormBody, field: string): string => {
  const value = form?.[field];

  // Postgres takes no NUL in text.
  return typeof value === 'string' ? value.replaceAll('\0', '') : '';
};

// Why a form came back, above it; what was typed is still in it.
export const formError = (message: string | null) =>
  message && html`<p class="error" role="alert">${message}</p>`;

// The refusal's words, for the form; any other error goes on.
export const refusalOf = (error: unknown): string => {
  if (!isRefusal(error)) {
    throw error;
  }

  return error.message;
};

// A form made something just now, by the same person: it is that form sent
// again (a double click, or Back and a correction), and changes what it made.
const SENT_AGAIN_MS = 2 * 60_000;

export const isJustMade = (
  made: { created_at: string | null; created_by?: string | null },
  user: { id: string },
) =>
  made.created_by === user.id &&
  Date.now() - Date.parse(made.created_at ?? '') < SENT_AGAIN_MS;

// What the form shows of a value besides its field, to tell what the person
// changed: the rest is left as it is by now.
export const shownValue = (field: string, value: string) =>
  html`<input type="hidden" name="was_${field}" value="${value}" />`;

export const isUnchanged = (form: FormBody, field: string): boolean =>
  form?.[`was_${field}`] !== undefined &&
  textIn(form, `was_${field}`) === textIn(form, field);

// One form of a person at a time: a double click sends two at once, and the
// second must see what the first did.
export class OneAtATime {
  private readonly running = new Map<
    string,
    { limit: ConcurrencyLimit; users: number }
  >();

  public async run<T>(userId: string, work: () => Promise<T>): Promise<T> {
    const entry = this.running.get(userId) ?? {
      limit: new ConcurrencyLimit(1),
      users: 0,
    };

    entry.users += 1;
    this.running.set(userId, entry);

    try {
      return await entry.limit.run(work);
    } finally {
      entry.users -= 1;

      if (!entry.users) {
        this.running.delete(userId);
      }
    }
  }
}

// Every value of a field that may come several times. The parser gives one as
// text, many as a list, and very many as an object.
export const listIn = (form: FormBody, field: string): string[] => {
  const value = form?.[field];

  return typeof value === 'string'
    ? [value]
    : Object.values(value ?? {}).filter((each) => typeof each === 'string');
};

export const parsed = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw new ValidationError(result.error.issues[0].message);
  }

  return result.data;
};

interface ICheckListItem {
  value: string;
  label: string;
  hint?: string | null;
}

// People or teams to tick. The form also says what it showed ticked, so that
// what somebody else changed meanwhile isn't undone (`changedChoice`).
export const checkList = ({
  field,
  legend,
  note,
  items,
  checked,
  shown = checked,
}: {
  field: string;
  legend: string;
  note?: string;
  items: ICheckListItem[];
  checked: string[];
  // What was ticked when the form was first shown, if it came back.
  shown?: string[];
}) => {
  // Who is chosen comes first: a list of hundreds shows a few at a time.
  const chosen = new Set([...shown, ...checked]);
  const ordered = [
    ...items.filter(({ value }) => chosen.has(value)),
    ...items.filter(({ value }) => !chosen.has(value)),
  ];

  return html`<fieldset class="checks">
    <legend>${legend}</legend>
    ${note && html`<p class="note">${note}</p>`}
    <input type="hidden" name="was_${field}" value="${shown.join(',')}" />
    ${
      items.length
        ? html`<div class="checks-list">
            ${ordered.map(
              ({ value, label, hint }) =>
                html`<label class="choice">
                  <input
                    type="checkbox"
                    name="${field}"
                    value="${value}"
                    ${checked.includes(value) && html`checked`}
                  />
                  <span>${label}${hint && html` <small>${hint}</small>`}</span>
                </label>`,
            )}
          </div>`
        : html`<p>Nobody to choose yet.</p>`
    }
  </fieldset>`;
};

export interface IChoice {
  checked: string[];
  shown: string[];
}

export const choiceIn = (form: FormBody, field: string): IChoice => ({
  checked: listIn(form, field),
  shown: textIn(form, `was_${field}`).split(',').filter(Boolean),
});

// `current` with what the person ticked and unticked.
export const changedChoice = (
  current: string[],
  { checked, shown }: IChoice,
): string[] => {
  const removed = shown.filter((id) => !checked.includes(id));
  const added = checked.filter((id) => !shown.includes(id));

  return [...new Set([...current, ...added])].filter(
    (id) => !removed.includes(id),
  );
};
