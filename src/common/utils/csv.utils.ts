// CSV files people open in a spreadsheet (RFC 4180: commas, CRLF line ends,
// quotes around a field that has a comma, a quote or a line break).

// Excel reads a CSV as UTF-8 only after this mark; without it, names in
// other alphabets come out garbled.
const BYTE_ORDER_MARK = '\uFEFF';

// A spreadsheet runs a cell that starts with one of these as a formula, so
// text people typed ("=HYPERLINK(...)") could run when the file is opened.
const FORMULA_START = /^[=+\-@\t\r]/;

// Where a cell may start inside a text: Excel splits lines at `;` where the
// comma is the decimal separator, and doesn't see the quotes around a field
// that isn't its cell's first.
const INNER_FORMULA_START = /([;\t\r\n])(?=[=+\-@])/g;
const INNER_PROTECTED = /([;\t\r\n])'(?=[=+\-@])/g;

// Text people typed, made safe to open: a ' before a formula keeps a spreadsheet
// from running it. Numbers the app formats need no such care.
export const csvText = (value: string | null | undefined) => {
  const text = (value ?? '').replace(INNER_FORMULA_START, "$1'");

  return FORMULA_START.test(text) ? `'${text}` : text;
};

// The text csvText wrote, read back: a spreadsheet keeps the ' it added.
export const fromCsvText = (text: string) =>
  (text.startsWith("'") && FORMULA_START.test(text.slice(1))
    ? text.slice(1)
    : text
  ).replace(INNER_PROTECTED, '$1');

const csvField = (value: string) =>
  /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

// Lines of a file, each ended by a line break: what toCsv writes after the
// mark, so that a big file can be written a part at a time.
export const csvLines = (rows: string[][]) =>
  rows.map((row) => `${row.map(csvField).join(',')}\r\n`).join('');

// A file's beginning: the byte order mark and the header line.
export const csvStart = (header: string[]) =>
  BYTE_ORDER_MARK + csvLines([header]);

export const toCsv = ([header, ...rows]: string[][]) =>
  csvStart(header) + csvLines(rows);
