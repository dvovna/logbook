// Reads the first sheet of an Excel workbook in a process of its own
// (readExcelRows in excel.reader.ts starts it). A file of a few hundred
// bytes can name a billion cells, which exceljs builds one by one: running
// out of memory aborts the process it happens in, so it must not be the app.
//
// The file has no `import`, on purpose. The build runs it as JavaScript; the
// tests and dev scripts start this .ts, which Node takes by dropping its
// types, as CommonJS and without the tsconfig paths.
(() => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { Workbook } = require('exceljs') as typeof import('exceljs');
  /* eslint-enable @typescript-eslint/no-require-imports */

  type CellValue = import('exceljs').CellValue;
  type Limits = import('./excel.reader').IExcelLimits;
  type Answer = import('./excel.reader').ExcelAnswer;

  const textOfCell = (value: CellValue): string => {
    if (value === null || value === undefined) {
      return '';
    }

    if (value instanceof Date) {
      return value.toISOString();
    }

    if (typeof value === 'object') {
      if ('richText' in value) {
        return value.richText
          .map(({ text }) => text)
          .join('')
          .trim();
      }

      if ('result' in value) {
        return textOfCell(value.result as CellValue);
      }

      if ('text' in value) {
        return textOfCell(value.text as CellValue);
      }

      return '';
    }

    return String(value).trim();
  };

  const read = async (content: Buffer, limits: Limits): Promise<Answer> => {
    const workbook = new Workbook();

    try {
      await workbook.xlsx.load(content as unknown as ArrayBuffer, {
        // What a sheet's rows don't need, and exceljs spreads over every
        // cell of the ranges they name.
        ignoreNodes: ['dataValidations', 'mergeCells', 'cols'],
      });
    } catch {
      return { problem: 'unreadable' };
    }

    const rows: { row: number; cells: string[] }[] = [];
    let characters = 0;

    workbook.worksheets[0]?.eachRow((row, rowNumber) => {
      if (rows.length >= limits.rows || characters > limits.characters) {
        return;
      }

      const cells: string[] = [];

      row.eachCell((cell, column) => {
        if (column > limits.columns || characters > limits.characters) {
          return;
        }

        // One long text of the file may stand in every cell.
        cells[column - 1] = textOfCell(cell.value);
        characters += cells[column - 1].length;
      });

      if (cells.some((cell) => cell)) {
        rows.push({
          row: rowNumber,
          cells: Array.from(cells, (cell) => cell ?? ''),
        });
      }
    });

    return characters > limits.characters ? { problem: 'too-large' } : { rows };
  };

  process.once(
    'message',
    ({ content, limits }: { content: Uint8Array; limits: Limits }) => {
      void read(Buffer.from(content), limits).then((answer) =>
        process.send?.(answer, undefined, undefined, () =>
          process.disconnect?.(),
        ),
      );
    },
  );
})();
