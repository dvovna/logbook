import {
  extensionOf,
  safeFileName,
} from '@modules/receipts/services/receipts-archive.service';

// Where a receipt's file is in the parts, e.g.
// `receipts/2026-05/Anna Kowalska - 1a2b3c4d.jpg`: the start of its ID tells
// a person's receipts apart, so that a part made later names them the same.
export const receiptPath = ({
  id,
  month,
  person_name,
  file_name,
}: {
  id: string;
  month: string | null;
  person_name: string;
  file_name: string;
}) =>
  `receipts/${month?.slice(0, 7) ?? 'no month'}/${safeFileName(person_name)} - ${id.slice(0, 8)}.${extensionOf(file_name)}`;
