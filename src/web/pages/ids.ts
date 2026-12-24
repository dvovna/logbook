const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

// An ID from an address or a form, before the database is asked: Postgres
// fails on one that is none.
export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);
