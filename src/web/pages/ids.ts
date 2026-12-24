const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/;

// An ID from an address or a form, before the database is asked: Postgres
// fails on one that is none. In lower case, as the database gives them: it
// would find one in upper case, which is equal to nothing then.
export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);
