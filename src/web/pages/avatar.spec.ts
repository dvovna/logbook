import { avatar, initialsOf } from 'src/web/pages/avatar';

describe('avatar', () => {
  it.each([
    ['Lea Novak', 'LN'],
    ['Ana Maria de la Cruz', 'AC'],
    ['ann@example.test', 'A'],
    ['  Żaneta  ', 'Ż'],
    ['', ''],
  ])('takes the first and the last word of %p', (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });

  it('shows them as text', () => {
    expect(avatar('<b> x').toString()).toContain('>&lt;X<');
  });
});
