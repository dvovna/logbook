import { zipSync, strToU8 } from 'fflate';
import { Workbook } from 'exceljs';
import { readExcelRows } from '@common/files/excel.reader';

const NS = 'http://schemas.openxmlformats.org';
const MAIN = `xmlns="${NS}/spreadsheetml/2006/main"`;
const EMAIL_ROW = '<row r="1"><c r="A1" t="str"><v>Email</v></c></row>';

interface IParts {
  rows?: string;
  beforeRows?: string;
  afterRows?: string;
  names?: string;
  strings?: string;
}

// A workbook of one sheet with these pieces of XML in it.
const workbookOf = ({
  rows = EMAIL_ROW,
  beforeRows = '',
  afterRows = '',
  names = '',
  strings,
}: IParts) =>
  Buffer.from(
    zipSync({
      'xl/workbook.xml': strToU8(
        `<workbook ${MAIN} xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="a" sheetId="1" r:id="rId1"/></sheets>${names}</workbook>`,
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
        `<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>${
          strings
            ? `<Relationship Id="rId2" Type="${NS}/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>`
            : ''
        }</Relationships>`,
      ),
      ...(strings ? { 'xl/sharedStrings.xml': strToU8(strings) } : {}),
      'xl/worksheets/sheet1.xml': strToU8(
        `<worksheet ${MAIN}>${beforeRows}<sheetData>${rows}</sheetData>${afterRows}</worksheet>`,
      ),
    }),
  );

const EMAIL = { rows: [{ row: 1, cells: ['Email'] }] };
const TOO_LARGE = { problem: 'too-large' };

// Each reading starts a process.
describe('readExcelRows', () => {
  it('reads the rows with text, with the empty cells between', async () => {
    const workbook = new Workbook();
    const sheet = workbook.addWorksheet('Team');
    sheet.addRow(['Email', null, 'Team']);
    sheet.addRow(['', '']);
    sheet.addRow([null, 'x']);

    expect(
      await readExcelRows(Buffer.from(await workbook.xlsx.writeBuffer())),
    ).toEqual({
      rows: [
        { row: 1, cells: ['Email', '', 'Team'] },
        { row: 3, cells: ['', 'x'] },
      ],
    });
  }, 30_000);

  it('reads a leave file of the most rows it may have', async () => {
    const workbook = new Workbook();
    workbook
      .addWorksheet('Leave')
      .addRows(
        Array.from({ length: 5001 }, (_, row) => [
          `person${row}@example.test`,
          'Annual leave',
          new Date(Date.UTC(2026, 0, 5)),
          new Date(Date.UTC(2026, 0, 9)),
          'Imported from the old system',
          'Platform',
        ]),
      );

    const answer = await readExcelRows(
      Buffer.from(await workbook.xlsx.writeBuffer()),
    );

    expect('rows' in answer && answer.rows).toHaveLength(5001);
  }, 30_000);

  // Files of under a kilobyte to 25 KB that exceljs spreads over the cells
  // they name.
  it.each<[string, IParts]>([
    [
      'data validation of every cell',
      {
        afterRows:
          '<dataValidations count="1"><dataValidation type="whole" sqref="A1:XFD1048576"><formula1>1</formula1></dataValidation></dataValidations>',
      },
    ],
    [
      'every cell merged',
      {
        afterRows:
          '<mergeCells count="1"><mergeCell ref="A1:XFD1048576"/></mergeCells>',
      },
    ],
    [
      '300 million columns',
      {
        beforeRows: '<cols><col min="1" max="300000000" width="9"/></cols>',
      },
    ],
  ])(
    'reads the rows of a sheet with %s',
    async (_what, parts) => {
      expect(await readExcelRows(workbookOf(parts))).toEqual(EMAIL);
    },
    30_000,
  );

  it('leaves out the columns no file of ours has', async () => {
    const rows = Array.from(
      { length: 5000 },
      (_, row) =>
        `<row r="${row + 1}"><c r="A${row + 1}"><v>1</v></c><c r="XFD${row + 1}"><v>1</v></c></row>`,
    ).join('');
    const answer = await readExcelRows(workbookOf({ rows }));

    expect('rows' in answer && answer.rows).toHaveLength(5000);
    expect('rows' in answer && answer.rows[0]).toEqual({
      row: 1,
      cells: ['1'],
    });
  }, 30_000);

  it('survives a file that takes the reader out of memory', async () => {
    const names =
      '<definedNames><definedName name="q">a!$A$1:$XFD$1048576</definedName></definedNames>';

    expect(await readExcelRows(workbookOf({ names }), { heapMb: 64 })).toEqual(
      TOO_LARGE,
    );
  }, 60_000);

  it('refuses one long text that stands in every cell', async () => {
    const rows = Array.from(
      { length: 100 },
      (_, row) =>
        `<row r="${row + 1}"><c r="A${row + 1}" t="s"><v>0</v></c></row>`,
    ).join('');
    const strings = `<sst ${MAIN}><si><t>${'x'.repeat(1_000_000)}</t></si></sst>`;

    expect(await readExcelRows(workbookOf({ rows, strings }))).toEqual(
      TOO_LARGE,
    );
  }, 30_000);

  it('gives up on a file that takes too long', async () => {
    expect(await readExcelRows(workbookOf({}), { timeoutMs: 1 })).toEqual(
      TOO_LARGE,
    );
  }, 30_000);

  it('says a file that is no workbook is unreadable', async () => {
    expect(await readExcelRows(Buffer.from('PK not a workbook'))).toEqual({
      problem: 'unreadable',
    });
  }, 30_000);
});
