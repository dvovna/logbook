export const MAX_RECEIPT_FILE_BYTES = 10 * 1024 * 1024;

export const RECEIPT_FILE_NAME = /\.(jpe?g|png|heic|webp|gif|pdf)$/i;

// Slack's checkbox group takes 10 options.
export const MAX_ACTIVE_REIMBURSEMENTS = 10;

export const MAX_RECEIPT_AMOUNT_CENTS = 100_000_000;

export const DRAFT_LIFETIME_DAYS = 30;

// What one person may send, so that nobody fills the database, which every
// workspace shares, with files: open drafts, and the files of the last
// RECEIVED_WITHIN_DAYS days. A phone photo is 1 to 4 MB.
export const MAX_DRAFTS_PER_PERSON = 50;
export const RECEIVED_WITHIN_DAYS = 30;
export const MAX_RECEIVED_BYTES_PER_PERSON = 500 * 1024 * 1024;

export const ARCHIVE_PART_BYTES = 20 * 1024 * 1024;

export const MAX_RECEIPT_REJECTION_REASON_LENGTH = 500;
