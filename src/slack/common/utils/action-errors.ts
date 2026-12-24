import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { isRefusal } from '@common/errors/refusals';

export type ActionErrorKind =
  'refusal' | 'not-found' | 'forbidden' | 'unexpected';

// A refusal is written for the user to read. Not found is apart because some
// of its messages name a record by its internal ID ('Client with id … not
// found'); forbidden because a message button only logs it.
export const classifyActionError = (error: unknown): ActionErrorKind => {
  if (error instanceof ForbiddenException) {
    return 'forbidden';
  }

  if (error instanceof NotFoundException) {
    return 'not-found';
  }

  return isRefusal(error) ? 'refusal' : 'unexpected';
};
