import { html } from 'src/web/pages/html';

// 'Lea Novak' → 'LN', 'ann@example.test' → 'A'.
export const initialsOf = (name: string): string => {
  const words = name.trim().split(/\s+/);

  return [words[0], ...words.slice(1).slice(-1)]
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
};

// Only beside the name itself: screen readers skip it.
export const avatar = (name: string) =>
  html`<span class="avatar" aria-hidden="true">${initialsOf(name)}</span>`;
