import { amountToType } from './amount';
import { Cell } from './xlsx';

/** Excel and other programs run a text that starts like this as a formula. */
const LIKE_A_FORMULA = /^[=+\-@\t\r]/;

/** Numbers and separators follow the language, because Excel expects those of the user's country. */
export function csv(titles: string[], rows: Cell[][], locale: string): string {
  const separator = amountToType('0.5', locale).includes(',') ? ';' : ',';
  const value = (cell: Cell) => {
    if ('date' in cell) return cell.date;
    if ('amount' in cell) return amountToType(cell.amount, locale);
    return LIKE_A_FORMULA.test(cell.text) ? `'${cell.text}` : cell.text;
  };
  const lines = [titles, ...rows.map((row) => row.map(value))].map((line) =>
    line.map((text) => quote(text, separator)).join(separator),
  );
  // Without this mark, Excel does not read the file as UTF-8.
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function quote(text: string, separator: string): string {
  return [separator, '"', '\r', '\n'].some((each) => text.includes(each))
    ? `"${text.replace(/"/g, '""')}"`
    : text;
}
