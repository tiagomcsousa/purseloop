/** Text, a calendar date (2026-12-19), or an exact decimal amount. */
export type Cell = { text: string } | { date: string } | { amount: string };

export interface Column {
  title: string;
  /** In characters. */
  width: number;
}

const HEADER_STYLE = 1;
const DATE_STYLE = 2;
/** By the number of decimals of the currency. */
const AMOUNT_STYLES: Record<number, number> = { 0: 3, 2: 4, 3: 5 };

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const DOCUMENT = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CONTENT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** An Excel file with one sheet, without a library (ADR-0016). */
export function xlsx(
  sheetName: string,
  columns: Column[],
  rows: Cell[][],
): Uint8Array<ArrayBuffer> {
  return zip({
    '[Content_Types].xml':
      `<Types xmlns="${PACKAGE}/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="${CONTENT}.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${CONTENT}.worksheet+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="${CONTENT}.styles+xml"/>` +
      `</Types>`,
    '_rels/.rels': relationships({ officeDocument: 'xl/workbook.xml' }),
    'xl/workbook.xml':
      `<workbook xmlns="${MAIN}" xmlns:r="${DOCUMENT}"><sheets>` +
      `<sheet name="${escape(sheetName)}" sheetId="1" r:id="worksheet"/>` +
      `</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': relationships({
      worksheet: 'worksheets/sheet1.xml',
      styles: 'styles.xml',
    }),
    'xl/styles.xml': styles(),
    'xl/worksheets/sheet1.xml': worksheet(columns, rows),
  });
}

function relationships(targets: Record<string, string>): string {
  const all = Object.entries(targets).map(
    ([type, target]) =>
      `<Relationship Id="${type}" Type="${DOCUMENT}/${type}" Target="${target}"/>`,
  );
  return `<Relationships xmlns="${PACKAGE}/relationships">${all.join('')}</Relationships>`;
}

function styles(): string {
  const font = (weight: string) => `<font>${weight}<sz val="11"/><name val="Calibri"/></font>`;
  const fill = (pattern: string) => `<fill><patternFill patternType="${pattern}"/></fill>`;
  const format = (id: number) => `<xf xfId="0" numFmtId="${id}" applyNumberFormat="1"/>`;
  return (
    `<styleSheet xmlns="${MAIN}">` +
    `<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.000"/></numFmts>` +
    `<fonts count="2">${font('')}${font('<b/>')}</fonts>` +
    // Excel expects these two fills to come first.
    `<fills count="2">${fill('none')}${fill('gray125')}</fills>` +
    `<borders count="1"><border/></borders>` +
    `<cellStyleXfs count="1"><xf/></cellStyleXfs>` +
    `<cellXfs count="6"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/>` +
    // Built in: 14 is a date in the order of the user's country, 3 and 4 are numbers.
    `${format(14)}${format(3)}${format(4)}${format(164)}</cellXfs>` +
    `</styleSheet>`
  );
}

function worksheet(columns: Column[], rows: Cell[][]): string {
  const widths = columns.map(
    ({ width }, index) =>
      `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
  );
  const header = columns.map(({ title }, index) =>
    textCell(title, `${letter(index)}1`, HEADER_STYLE),
  );
  const lines = rows.map((row, index) => {
    const number = index + 2;
    const cells = row.map((cell, column) => cellXml(cell, `${letter(column)}${number}`));
    return `<row r="${number}">${cells.join('')}</row>`;
  });
  return (
    `<worksheet xmlns="${MAIN}">` +
    `<sheetViews><sheetView workbookViewId="0">` +
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>` +
    `</sheetView></sheetViews>` +
    `<cols>${widths.join('')}</cols>` +
    `<sheetData><row r="1">${header.join('')}</row>${lines.join('')}</sheetData>` +
    `<autoFilter ref="A1:${letter(columns.length - 1)}${rows.length + 1}"/>` +
    `</worksheet>`
  );
}

/** After Z come AA and AB. A household can have many members. */
function letter(column: number): string {
  const last = String.fromCharCode('A'.charCodeAt(0) + (column % 26));
  return column < 26 ? last : letter(Math.floor(column / 26) - 1) + last;
}

function cellXml(cell: Cell, place: string): string {
  if ('text' in cell) return cell.text ? textCell(cell.text, place, 0) : '';
  if ('date' in cell) return `<c r="${place}" s="${DATE_STYLE}"><v>${serial(cell.date)}</v></c>`;
  const decimals = cell.amount.split('.')[1]?.length ?? 0;
  return `<c r="${place}" s="${AMOUNT_STYLES[decimals] ?? 0}"><v>${cell.amount}</v></c>`;
}

function textCell(text: string, place: string, style: number): string {
  return `<c r="${place}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escape(text)}</t></is></c>`;
}

function escape(text: string): string {
  return (
    text
      // XML cannot hold control characters, and Excel refuses the whole file.
      .replace(/[^\P{Cc}\t\n\r]/gu, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  );
}

/** Excel stores a date as a number of days. */
function serial(date: string): number {
  const days = (Date.parse(`${date}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000;
  // Excel believes that 1900 had a 29 February, which is day 60.
  return days > 60 ? days : days - 1;
}

/** Not compressed, because the browser can only do that asynchronously. */
function zip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const contents: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const [path, xml] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${xml}`);
    const details = [
      short(20), // version
      short(0x0800), // names are UTF-8
      short(0), // not compressed
      short(0), // time
      short(0x21), // date: 1 January 1980, the earliest
      long(crc32(data)),
      long(data.length),
      long(data.length),
      short(name.length),
      short(0), // no extra field
    ];
    const header = join([long(0x04034b50), ...details]);
    contents.push(header, name, data);
    // No comment, disk number or attributes.
    const nothing = new Uint8Array(10);
    directory.push(long(0x02014b50), short(20), ...details, nothing, long(offset), name);
    offset += header.length + name.length + data.length;
  }
  const index = join(directory);
  const count = short(Object.keys(files).length);
  const end = [long(0x06054b50), long(0), count, count, long(index.length), long(offset), short(0)];
  return join([...contents, index, ...end]);
}

function short(value: number): Uint8Array {
  return Uint8Array.of(value, value >>> 8);
}

function long(value: number): Uint8Array {
  return Uint8Array.of(value, value >>> 8, value >>> 16, value >>> 24);
}

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const result = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc;
});

function crc32(data: Uint8Array): number {
  let crc = -1;
  for (const byte of data) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff];
  return ~crc >>> 0;
}
