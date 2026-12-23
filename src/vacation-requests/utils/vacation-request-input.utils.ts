import VacationType from '@common/enums/vacation-type.enum';
import { MAX_COMMENT_LENGTH } from '@common/constants/text-limits';
import { DAY_MS } from '@common/utils/date.utils';
import { ValidationError } from '@common/errors/validation.error';

// What a request may say, whichever way it comes in: the Slack forms check
// the same, so these only fire for other callers.

// Three years: the longest parental leaves. Every day of a request is looked
// at one by one, and its balance once per vacation year it touches, so
// without a limit one request could keep the whole app busy.
export const MAX_REQUEST_DAYS = 3 * 366;
// How far from today a request may lie, past ones HR records included.
const MAX_YEARS_FROM_TODAY = 10;

export const assertRequestPeriod = (startDate: Date, endDate: Date) => {
  const first = startDate.getTime();
  const last = endDate.getTime();

  if (Number.isNaN(first) || Number.isNaN(last)) {
    throw new ValidationError('Choose a start and an end date', 'dates');
  }

  assertDatesInOrder(startDate, endDate);

  if ((last - first) / DAY_MS >= MAX_REQUEST_DAYS) {
    throw new ValidationError(
      'One request can cover at most three years',
      'dates',
    );
  }

  const furthest = MAX_YEARS_FROM_TODAY * 366 * DAY_MS;

  if (Date.now() - first > furthest || last - Date.now() > furthest) {
    throw new ValidationError(
      `The dates have to be within ${MAX_YEARS_FROM_TODAY} years of today`,
      'dates',
    );
  }
};

const assertDatesInOrder = (startDate: Date, endDate: Date) => {
  if (endDate.getTime() < startDate.getTime()) {
    throw new ValidationError(
      "The end date can't be before the start date",
      'dates',
    );
  }
};

export const assertVacationType = (type: VacationType) => {
  if (!Object.values(VacationType).includes(type)) {
    throw new ValidationError('Invalid vacation type', 'type');
  }
};

export const assertCommentLength = (comment: string | null | undefined) => {
  if (comment && comment.length > MAX_COMMENT_LENGTH) {
    throw new ValidationError(
      `Comment must be at most ${MAX_COMMENT_LENGTH} characters`,
      'comment',
    );
  }
};

export const assertCommentForOther = (
  type: VacationType,
  comment: string | null | undefined,
) => {
  if (type === VacationType.Other && !comment?.trim()) {
    throw new ValidationError(
      'Comment is required when type is Other',
      'comment',
    );
  }
};
