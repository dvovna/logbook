import { ConcurrencyLimit } from '@common/utils/concurrency-limit';

// Files that hold tens of megabytes in memory while they are made and sent
// (receipts and their archives, a year of time as CSV): one at a time in the
// process, whoever asked. As many at once as there are job slots is more than
// a machine of 512 MB has.
export const heavyFiles = new ConcurrencyLimit(1);
