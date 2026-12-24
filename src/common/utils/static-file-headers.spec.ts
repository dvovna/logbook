import { setStaticFileHeaders } from './static-file-headers';

const headersOf = (path: string) => {
  const setHeader = jest.fn();
  setStaticFileHeaders({ setHeader }, path);
  return setHeader.mock.calls;
};

describe('setStaticFileHeaders', () => {
  it('lets browsers keep the fonts', () => {
    expect(headersOf('/app/public/fonts/plex-sans-latin.woff2')).toEqual([
      ['Cache-Control', 'public, max-age=31536000, immutable'],
    ]);
  });

  it('leaves files that change under their name alone', () => {
    expect(headersOf('/app/public/app.css')).toEqual([]);
  });
});
