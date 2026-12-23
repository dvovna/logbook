import { fork } from 'node:child_process';
import { extname, join } from 'node:path';
import { ConcurrencyLimit } from '@common/utils/concurrency-limit';

export interface IExcelLimits {
  // Rows with text; the files' own limits are lower and tell how many a
  // file may have.
  rows: number;
  columns: number;
  characters: number;
}

export type ExcelAnswer =
  | { rows: { row: number; cells: string[] }[] }
  | { problem: 'unreadable' | 'too-large' };

interface IChildOptions {
  heapMb: number;
  timeoutMs: number;
}

const LIMITS: IExcelLimits = {
  rows: 10_000,
  columns: 100,
  characters: 5_000_000,
};

// Beside the app on a machine of 512 MB (deploy/). A file of 5000 rows takes
// about a second and well under this.
const CHILD: IChildOptions = { heapMb: 192, timeoutMs: 30_000 };

// Next to this file: excel.child.js in the build, excel.child.ts in the tests
// and dev scripts.
const CHILD_FILE = join(__dirname, `excel.child${extname(__filename)}`);

// Each reading is a process with its own memory: one at a time.
const oneAtATime = new ConcurrencyLimit(1);

// The rows with text of a workbook's first sheet, read in a process of its
// own (excel.child.ts). One that runs out of memory or time is a file that
// holds too much, and the app goes on.
export const readExcelRows = (
  content: Buffer,
  options: Partial<IChildOptions> = {},
): Promise<ExcelAnswer> =>
  oneAtATime.run(() => readInChild(content, { ...CHILD, ...options }));

const readInChild = (
  content: Buffer,
  { heapMb, timeoutMs }: IChildOptions,
): Promise<ExcelAnswer> =>
  new Promise((resolve, reject) => {
    const child = fork(CHILD_FILE, [], {
      // The file is a stranger's: the process that reads it gets none of the
      // app's secrets.
      env: {},
      execArgv: [`--max-old-space-size=${heapMb}`],
      serialization: 'advanced',
      // Without the report V8 prints when it runs out of memory.
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    let answer: ExcelAnswer | undefined;

    child.once('message', (message) => {
      answer = message as ExcelAnswer;
    });
    child.once('error', (error) => {
      clearTimeout(timer);
      child.kill('SIGKILL');
      reject(error);
    });
    child.once('close', (code, signal) => {
      clearTimeout(timer);

      if (answer) {
        resolve(answer);
      } else if (signal) {
        // Out of memory (V8 aborts) or killed by the timer.
        resolve({ problem: 'too-large' });
      } else {
        reject(new Error(`The Excel reader ended with code ${code}`));
      }
    });
    // A child that died before it took the file: `close` tells.
    child.send({ content, limits: LIMITS }, () => undefined);
  });
