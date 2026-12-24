import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';

export type ZipSink = (chunk: Buffer) => void | Promise<void>;

// A ZIP written piece by piece: each piece of a file is compressed and given
// to the sink before the next is asked for, so that neither the files nor
// (where the sink writes to disk) the archive are held in memory.
export class ZipArchive {
  private readonly zip: Zip;

  // What fflate gave out, synchronously, and the sink hasn't taken yet.
  private pending: Buffer[] = [];

  private error: Error | null = null;

  public constructor(private readonly sink: ZipSink) {
    this.zip = new Zip((error, chunk) => {
      if (error) {
        this.error = error;
      } else if (chunk.length) {
        this.pending.push(
          Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength),
        );
      }
    });
  }

  public async addText(
    name: string,
    chunks: Iterable<string> | AsyncIterable<string>,
  ): Promise<void> {
    const entry = new ZipDeflate(name, { level: 6 });

    this.zip.add(entry);

    for await (const chunk of chunks) {
      entry.push(Buffer.from(chunk));
      await this.flush();
    }

    entry.push(new Uint8Array(0), true);
    await this.flush();
  }

  // Stored as it is: images and PDFs are compressed already.
  public async addFile(name: string, content: Buffer): Promise<void> {
    const entry = new ZipPassThrough(name);

    this.zip.add(entry);
    entry.push(content, true);
    await this.flush();
  }

  public async finish(): Promise<void> {
    this.zip.end();
    await this.flush();
  }

  private async flush() {
    if (this.error) {
      throw this.error;
    }

    const chunks = this.pending;

    this.pending = [];

    for (const chunk of chunks) {
      await this.sink(chunk);
    }
  }
}
