import { timingSafeEqual } from 'crypto';
import { Request } from 'express';

export const readCookie = (req: Request, name: string) =>
  (req.headers.cookie ?? '')
    .split(';')
    .map((part) => part.trim().split('='))
    .find(([key]) => key === name)?.[1];

// Compares a secret a cookie holds with what came back.
export const sameSecret = (
  expected: string | undefined,
  actual: string | undefined,
) =>
  !!expected &&
  !!actual &&
  expected.length === actual.length &&
  timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
