// A piece of a page that is safe to put in one as it is.
export class Html {
  public constructor(private readonly text: string) {}

  public toString() {
    return this.text;
  }
}

export type HtmlValue =
  Html | string | number | null | undefined | false | HtmlValue[];

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const textOf = (value: HtmlValue): string => {
  if (Array.isArray(value)) {
    return value.map(textOf).join('');
  }

  if (value instanceof Html) {
    return value.toString();
  }

  return value === null || value === undefined || value === false
    ? ''
    : String(value).replace(/[&<>"']/g, (character) => ENTITIES[character]);
};

// The only way pages are written: every value is escaped, for text and for an
// attribute in quotes, unless it is made with this too.
export const html = (strings: TemplateStringsArray, ...values: HtmlValue[]) =>
  new Html(
    strings.reduce((text, part, i) => text + textOf(values[i - 1]) + part),
  );
