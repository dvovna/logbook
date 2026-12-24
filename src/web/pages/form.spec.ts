import { changedChoice, choiceIn, listIn } from 'src/web/pages/form';

describe('Forms', () => {
  it('reads a field sent once, several times, as an object, and not at all', () => {
    expect(listIn({ a: 'x' }, 'a')).toEqual(['x']);
    expect(listIn({ a: ['x', 'y'] }, 'a')).toEqual(['x', 'y']);
    expect(listIn({ a: { 0: 'x', 1: 'y' } }, 'a')).toEqual(['x', 'y']);
    expect(listIn({}, 'a')).toEqual([]);
    expect(listIn(undefined, 'a')).toEqual([]);
  });

  it('changes only what was ticked and unticked', () => {
    // Shown a and b; c came and a went meanwhile. b is unticked, d ticked.
    const choice = choiceIn({ who: ['a', 'd'], was_who: 'a,b' }, 'who');

    expect(changedChoice(['b', 'c'], choice)).toEqual(['c', 'd']);
  });
});
