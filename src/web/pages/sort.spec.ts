import { addressOf, sorted, sortHeaders, sortIn } from 'src/web/pages/sort';

const COLUMNS = ['name', 'days'] as const;

describe('sortIn', () => {
  it('reads a column and its direction', () => {
    expect(sortIn('name', COLUMNS)).toEqual({
      column: 'name',
      descending: false,
    });
    expect(sortIn('-days', COLUMNS)).toEqual({
      column: 'days',
      descending: true,
    });
  });

  it.each([undefined, '', '-', 'password', '--name', ['name'], 'toString'])(
    'ignores %p',
    (value) => {
      expect(sortIn(value, COLUMNS)).toBeNull();
    },
  );
});

describe('sorted', () => {
  const items = [
    { name: 'Żaneta', days: 10 },
    { name: '', days: 2 },
    { name: 'bob', days: 10 },
    { name: 'Ann', days: 9 },
  ];
  const by = (sort: string) =>
    sorted(items, sortIn(sort, COLUMNS), {
      name: ({ name }) => name,
      days: ({ days }) => days,
    }).map(({ name }) => name);

  it('sorts text as people do, with what is empty last either way', () => {
    expect(by('name')).toEqual(['Ann', 'bob', 'Żaneta', '']);
    expect(by('-name')).toEqual(['Żaneta', 'bob', 'Ann', '']);
  });

  it('sorts numbers as numbers, and keeps equal ones in their order', () => {
    expect(by('days')).toEqual(['', 'Ann', 'Żaneta', 'bob']);
    expect(by('-days')).toEqual(['Żaneta', 'bob', 'Ann', '']);
  });
});

describe('sortHeaders', () => {
  const header = sortHeaders<(typeof COLUMNS)[number]>(
    { column: 'days', descending: true },
    (sort) => addressOf('/app', { team: '', sort }, 'at'),
  );

  it('turns the order round, and says which it is', () => {
    const text = header('days', 'Days', { isNumber: true }).toString();

    expect(text).toContain('aria-sort="descending"');
    expect(text).toContain('href="/app?sort=days#at"');
    expect(text).toContain('↓');
  });

  it('starts another column its own way', () => {
    const name = header('name', 'Name').toString();

    expect(name).toContain('href="/app?sort=name#at"');
    expect(name).not.toContain('aria-sort');
    expect(header('name', 'Name', { isNumber: true }).toString()).toContain(
      'href="/app?sort=-name#at"',
    );
  });
});
