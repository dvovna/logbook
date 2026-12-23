import { ValidationError } from '@common/errors/validation.error';

// The entry still waits for the approver, but not as their screen showed it,
// so nothing was decided.
export class TimeEntryChangedSinceSeenError extends ValidationError {
  public constructor() {
    super(
      'This time entry changed since you opened the list. Look at it again.',
    );
  }
}
