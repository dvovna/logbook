import { Response } from 'express';
import { ZipSink } from '@common/utils/zip-archive';

// A browser that takes nothing for this long (a laptop put to sleep) is cut
// off, so that its download doesn't keep the others waiting.
const STALLED_AFTER_MS = 60_000;
// And one that takes a little now and then, after this long in all.
export const DOWNLOAD_MS = 30 * 60_000;

// The person closed the page or lost the connection: nothing to report.
export class DownloadLeftError extends Error {}

// Gives what is written to the browser as it is made, waiting while the
// browser is slower.
export const sinkTo =
  (res: Response): ZipSink =>
  (chunk) =>
    new Promise((resolve, reject) => {
      if (res.closed || res.destroyed) {
        reject(new DownloadLeftError());

        return;
      }

      if (res.write(chunk)) {
        resolve();

        return;
      }

      const settle = (left: boolean) => {
        clearTimeout(timer);
        res.off('drain', drained);
        res.off('close', closed);

        if (left) {
          reject(new DownloadLeftError());
        } else {
          resolve();
        }
      };
      const drained = () => settle(false);
      const closed = () => settle(true);
      const timer = setTimeout(() => settle(true), STALLED_AFTER_MS);

      res.once('drain', drained);
      res.once('close', closed);
    });

// Sends what `write` makes as a file. One that fails halfway is cut off, not
// ended: the browser then says the download failed, instead of keeping half
// an archive that looks whole.
export const sendZip = async (
  res: Response,
  filename: string,
  write: (sink: ZipSink) => Promise<unknown>,
) => {
  // Nest answers a POST with 201 unless told otherwise.
  res.status(200).type('application/zip').attachment(filename);

  const timer = setTimeout(() => res.destroy(), DOWNLOAD_MS);

  try {
    await write(sinkTo(res));
    res.end();
  } catch (error) {
    if (res.headersSent) {
      res.destroy();
    }

    if (!(error instanceof DownloadLeftError)) {
      throw error;
    }
  } finally {
    clearTimeout(timer);
  }
};
