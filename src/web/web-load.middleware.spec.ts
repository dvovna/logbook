import { EventEmitter } from 'events';
import { NextFunction, Request, Response } from 'express';
import {
  WEB_LOAD_LIMITS,
  webLoadMiddleware,
} from 'src/web/web-load.middleware';

const { perSession, running, waiting } = WEB_LOAD_LIMITS;

describe('The load the web may put on the app', () => {
  let handle: ReturnType<typeof webLoadMiddleware>;
  let made: Response[];

  beforeEach(() => {
    handle = webLoadMiddleware();
    made = [];
  });

  const ask = async (
    session: string | null,
    { method = 'GET', path = '/calendar' } = {},
  ) => {
    const res = Object.assign(new EventEmitter(), {
      statusCode: 200,
      status(code: number) {
        this.statusCode = code;

        return this;
      },
      set() {
        return this;
      },
      type() {
        return this;
      },
      send() {
        return this;
      },
    }) as unknown as Response;

    void handle(
      {
        method,
        path,
        headers: session ? { cookie: `__Host-logbook=${session}` } : {},
      } as unknown as Request,
      res,
      (() => made.push(res)) as NextFunction,
    );
    await new Promise(setImmediate);

    return res;
  };
  const finish = async (res: Response) => {
    res.emit('finish');
    res.emit('close');
    await new Promise(setImmediate);
  };

  it('makes a few pages at once, and the next as each is done', async () => {
    for (let i = 0; i < running + 2; i++) {
      await ask(`s${i}`);
    }

    expect(made).toHaveLength(running);
    await finish(made[0]);
    expect(made).toHaveLength(running + 1);
  });

  it('refuses one browser that asks for too much, and lets others in', async () => {
    const answers: Response[] = [];

    for (let i = 0; i <= perSession; i++) {
      answers.push(await ask('greedy'));
    }

    expect(answers.map(({ statusCode }) => statusCode)).toEqual([
      ...Array<number>(perSession).fill(200),
      429,
    ]);
    expect((await ask('other')).statusCode).toBe(200);

    // Everything is counted off again.
    for (let i = 0; i <= perSession; i++) {
      await finish(made[i]);
    }

    expect(made).toHaveLength(perSession + 1);
    expect((await ask('greedy')).statusCode).toBe(200);
  });

  it('refuses everyone once too many wait, but no download', async () => {
    for (let i = 0; i < running + waiting; i++) {
      await ask(null);
    }

    expect((await ask('one-more')).statusCode).toBe(503);

    const before = made.length;

    await ask('admin', { method: 'POST', path: '/export/data' });
    expect(made).toHaveLength(before + 1);
  });

  it('gives the place of whoever left while waiting to the next', async () => {
    for (let i = 0; i < running; i++) {
      await ask(null);
    }

    const left = await ask(null);

    Object.assign(left, { destroyed: true });
    await ask(null);
    await finish(made[0]);
    expect(made).toHaveLength(running + 1);
    expect(made).not.toContain(left);
  });
});
