// A file of the export: `holds` is what the README says of it.
export interface IExportFile {
  name: string;
  holds: string;
  header: string[];
  // In pages where a table may be too big to hold.
  rows: string[][] | AsyncIterable<string[][]>;
}

export interface IExportSummary {
  files: { name: string; lines: number }[];
}
