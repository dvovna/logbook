import { html } from 'src/web/pages/html';

// 'Lea Novak' → 'LN', 'ann@example.test' → 'A'.
export const initialsOf = (name: string): string => {
  const words = name.trim().split(/\s+/);

  return [words[0], ...words.slice(1).slice(-1)]
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
};

// The classes .avatar--0 to .avatar--5 of app.css.
const COLOURS = 6;

// By the name, so that a person has one colour on every page.
export const colourOf = (name: string): number =>
  Array.from(name.trim()).reduce(
    (sum, character) => (sum * 31 + (character.codePointAt(0) ?? 0)) % 9973,
    0,
  ) % COLOURS;

// Only beside the name itself: screen readers skip it.
export const avatar = (name: string) =>
  html`<span class="avatar avatar--${colourOf(name)}" aria-hidden="true"
    >${initialsOf(name)}</span
  >`;
