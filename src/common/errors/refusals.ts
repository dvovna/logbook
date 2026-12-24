import { DuplicatedRecordError } from '@common/errors/duplicated-record.error';
import EntityHasDependenciesError from '@common/errors/entity-has-dependencies.error';
import MaxItemsCountReachedError from '@common/errors/max-items-count-reached.error';
import PrimaryEntityDeleteError from '@common/errors/primary-entity-delete.error';
import { ValidationError } from '@common/errors/validation.error';

const REFUSALS: (abstract new (...args: never[]) => Error)[] = [
  ValidationError,
  DuplicatedRecordError,
  MaxItemsCountReachedError,
  EntityHasDependenciesError,
  PrimaryEntityDeleteError,
];

// What someone asked for is against a rule: the message is written for them
// to read.
export const isRefusal = (error: unknown): error is Error =>
  REFUSALS.some((type) => error instanceof type);
