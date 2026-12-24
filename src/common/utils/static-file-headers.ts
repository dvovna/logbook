import type { Response } from 'express';

// The files of public/ are asked for again on every page, which is too late
// for a font: the text is drawn by then. So browsers keep the fonts, and a
// changed font needs a new file name.
export const setStaticFileHeaders = (
  res: Pick<Response, 'setHeader'>,
  path: string,
) => {
  if (path.endsWith('.woff2')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
};
