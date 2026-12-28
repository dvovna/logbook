import { readFileSync } from 'fs';
import { avatar, colourOf, initialsOf } from 'src/web/pages/avatar';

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

  it('gives a person one colour, of those the stylesheet has', () => {
    const css = readFileSync('public/app.css', 'utf8');
    const names = ['Lea Novak', 'Żaneta', '', 'Anna', 'Bob', 'Carla', 'Dan'];
    const colours = names.map(colourOf);

    expect(names.map(colourOf)).toEqual(colours);
    expect(new Set(colours).size).toBeGreaterThan(2);
    colours.forEach((colour) => expect(css).toContain(`.avatar--${colour} {`));
  });
});
