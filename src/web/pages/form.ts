import { ConcurrencyLimit } from '@common/utils/concurrency-limit';
import { isRefusal } from '@common/errors/refusals';
import { html } from 'src/web/pages/html';

// What a form sent: text by field name.
export type FormBody = Record<string, unknown> | undefined;

export const textIn = (form: FormBody, field: string): string => {
  const value = form?.[field];

  return typeof value === 'string' ? value : '';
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
