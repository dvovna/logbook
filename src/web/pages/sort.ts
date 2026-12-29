import { html } from 'src/web/pages/html';

export interface ISort<Column extends string = string> {
  column: Column;
  descending: boolean;
}

// `?sort=name`, `?sort=-name`. Null for anything that is no column of the
// table: then its own order holds.
export const sortIn = <Column extends string>(
  value: unknown,
  columns: readonly Column[],
): ISort<Column> | null => {
  if (typeof value !== 'string') {
    return null;
  }

  const descending = value.startsWith('-');
  const column = columns.find(
    (each) => each === (descending ? value.slice(1) : value),
  );

  return column ? { column, descending } : null;
};

export const sortParam = (sort: ISort | null): string =>
  sort ? `${sort.descending ? '-' : ''}${sort.column}` : '';

// An address with what is set of `query`, and the place in the page.
export const addressOf = (
  path: string,
  query: Record<string, string | number>,
  place?: string,
): string => {
  const params = new URLSearchParams(
    Object.entries(query)
      .filter(([, value]) => value !== '')
      .map(([name, value]) => [name, String(value)]),
  ).toString();

  return `${path}${params ? `?${params}` : ''}${place ? `#${place}` : ''}`;
};

const compare = (a: string | number, b: string | number): number =>
  typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b));

// Equal ones keep the order they come in, and what is empty goes last, either
// way.
export const sorted = <Item, Column extends string>(
  items: Item[],
  sort: ISort<Column> | null,
  valueOf: Record<Column, (item: Item) => string | number>,
): Item[] => {
  if (!sort) {
    return items;
  }

  const read = valueOf[sort.column];

  return [...items].sort((left, right) => {
    const [a, b] = [read(left), read(right)];

    if (a === '' || b === '') {
      return Number(a === '') - Number(b === '');
    }

    return sort.descending ? compare(b, a) : compare(a, b);
  });
};

// A column's title that sorts the table by it, and turns the order round when
// it does already.
export const sortHeaders =
  <Column extends string>(
    current: ISort<Column>,
    address: (sort: string) => string,
  ) =>
  (
    column: Column,
    label: string,
    {
      isNumber = false,
      // The biggest, or the latest, is what people look for.
      descendingFirst = isNumber,
    }: { isNumber?: boolean; descendingFirst?: boolean } = {},
  ) => {
    const isCurrent = current.column === column;
    const descending = isCurrent ? !current.descending : descendingFirst;

    return html`<th
      scope="col"
      class="${isNumber && 'number'}"
      ${isCurrent && html`aria-sort="${current.descending ? 'descending' : 'ascending'}"`}
    >
      <a class="sort" href="${address(sortParam({ column, descending }))}"
        >${label}<span aria-hidden="true"
          >${isCurrent && (current.descending ? '↓' : '↑')}</span
        ></a
      >
    </th>`;
  };
