/** Catches the files that the app downloads. Create it in `beforeEach`. */
export class SavedFiles {
  readonly all: File[] = [];

  constructor() {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    URL.createObjectURL = (file) => {
      this.all.push(file as File);
      return 'blob:export';
    };
    URL.revokeObjectURL = () => undefined;
  }
}

/** The cells of each row, by their column. The file is not compressed, so its sheet can be read as text. */
export async function excelRows(file: File): Promise<string[][]> {
  const content = new TextDecoder().decode(await file.arrayBuffer());
  const xml = /<worksheet.*<\/worksheet>/s.exec(content)![0];
  const sheet = new DOMParser().parseFromString(xml, 'application/xml');
  const places = Array.from(sheet.querySelectorAll('row:first-child c'), columnOf);
  return Array.from(sheet.querySelectorAll('row'), (row) => {
    const cells = new Map(
      Array.from(row.querySelectorAll('c'), (cell) => [columnOf(cell), cell.textContent!]),
    );
    expect(places).toEqual(expect.arrayContaining([...cells.keys()]));
    return places.map((place) => cells.get(place) ?? '');
  });
}

export async function csvLines(file: File): Promise<string[]> {
  return new TextDecoder().decode(await file.arrayBuffer()).split('\r\n');
}

function columnOf(cell: Element): string {
  return cell.getAttribute('r')!.replace(/\d+$/, '');
}
