import { randomBytes } from 'crypto';
import { unzipSync } from 'fflate';
import { ZipArchive } from '@common/utils/zip-archive';

describe('ZipArchive', () => {
  it('writes texts and files that unzip as they were', async () => {
    const chunks: Buffer[] = [];
    const zip = new ZipArchive((chunk) => void chunks.push(chunk));

    await zip.addText('a.csv', ['é,1\r\n', '2\r\n']);
    await zip.addText('empty.txt', []);
    await zip.addFile('r/x.jpg', Buffer.from([0, 255, 7]));
    await zip.finish();

    const files = unzipSync(Buffer.concat(chunks));

    expect(Object.keys(files)).toEqual(['a.csv', 'empty.txt', 'r/x.jpg']);
    expect(Buffer.from(files['a.csv']).toString()).toBe('é,1\r\n2\r\n');
    expect(files['empty.txt']).toHaveLength(0);
    expect([...files['r/x.jpg']]).toEqual([0, 255, 7]);
  });

  it("gives out a text's bytes before the text ends", async () => {
    let written = 0;
    let writtenByLastChunk = 0;
    const zip = new ZipArchive((chunk) => {
      written += chunk.length;
    });

    function* text() {
      for (let i = 0; i < 200; i++) {
        writtenByLastChunk = written;
        yield randomBytes(5_000).toString('hex');
      }
    }

    await zip.addText('big.csv', text());

    expect(writtenByLastChunk).toBeGreaterThan(500_000);
  });

  it('waits for the sink before it asks for more', async () => {
    let writing = false;
    const zip = new ZipArchive(async () => {
      writing = true;
      await new Promise((resolve) => setImmediate(resolve));
      writing = false;
    });
    const seen: boolean[] = [];

    function* text() {
      for (let i = 0; i < 20; i++) {
        seen.push(writing);
        yield randomBytes(50_000).toString('hex');
      }
    }

    await zip.addText('big.csv', text());

    expect(seen).not.toContain(true);
  });

  it('fails when the sink fails', async () => {
    const zip = new ZipArchive(() => {
      throw new Error('disk full');
    });

    await expect(zip.addFile('x.jpg', Buffer.from([1]))).rejects.toThrow(
      'disk full',
    );
  });
});
