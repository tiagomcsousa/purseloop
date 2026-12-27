import { AppHarness, UNAVAILABLE } from '../../testing/app-harness';

const category = (id: string, kind: string, starterKey: string) => ({
  id,
  kind,
  starterKey,
  name: null,
  icon: 'DOTS',
  colour: 'GREY',
  archived: false,
});
const CATEGORIES = [category('food', 'EXPENSE', 'GROCERIES'), category('pay', 'INCOME', 'SALARY')];
const entry = (date: string, amount: string, more: object = {}) => ({
  id: `${date}-${amount}`,
  kind: 'EXPENSE',
  amount,
  currency: 'EUR',
  date,
  categoryId: 'food',
  counterparty: null,
  description: null,
  payerId: null,
  paidFromSharedAccount: false,
  addedBy: null,
  split: null,
  ...more,
});
const INCOME = { kind: 'INCOME', categoryId: 'pay' };
const DECEMBER = [
  entry('2026-12-19', '0.10', { counterparty: 'Fish & <Chips>', description: 'Say "hi"; bye' }),
  entry('2026-12-18', '0.20', { description: '=1+1' }),
  entry('2026-12-05', '500', { currency: 'JPY' }),
  entry('2026-12-01', '1950.00', INCOME),
];
const ENTRIES = '/api/spaces/space-id/entries';

describe('Export', () => {
  let app: AppHarness;
  let saved: File[];

  const card = () => app.text(app.sheet()!.querySelector('.file'));
  const cardShows = (expected: string) => vi.waitFor(() => expect(card()).toContain(expected));
  const main = () => app.sheet()!.querySelector<HTMLButtonElement>('.main')!;
  const save = async () => {
    await vi.waitFor(() => expect(main().disabled).toBe(false));
    main().click();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    return saved[0];
  };

  async function answer(
    query: string,
    entries: object[],
    nextCursor: string | null = null,
  ): Promise<void> {
    (await app.call(`${ENTRIES}?${query}`)).flush({
      entries,
      transfers: [],
      shares: [],
      nextCursor,
    });
  }

  async function open(label = 'Export'): Promise<void> {
    app.click(label);
    await vi.waitFor(() => expect(app.sheet()?.querySelector('.main')).toBeTruthy());
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    saved = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    URL.createObjectURL = (file) => {
      saved.push(file as File);
      return 'blob:export';
    };
    URL.revokeObjectURL = () => undefined;
    app = new AppHarness();
    await app.startSignedIn();
    (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
    await answer('period=2026-12', []);
    (await app.call('/api/spaces/space-id/summary?period=2026-12')).flush({
      totals: [],
      categories: [],
    });
  });

  afterEach(() => {
    app.http.verify();
    app.cleanUp();
    Reflect.deleteProperty(navigator, 'canShare');
    Reflect.deleteProperty(navigator, 'share');
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('starts with the month on screen and says what the file will have', async () => {
    await open();
    await app.sheetShows('December 2026');
    await answer('period=2026-12&size=500', DECEMBER);

    await cardShows('purseloop-2026-12.xlsx');
    expect(card()).toContain('4 entries · Dec 1 – Dec 19');
    expect(card()).toContain('Spent€0.30Earned€1,950.00');
    expect(card()).toContain('Spent¥500Earned¥0');
  });

  it('saves an Excel file with real dates and exact amounts', async () => {
    await open();
    await answer('period=2026-12&size=500', DECEMBER);

    const file = await save();

    expect(file.name).toBe('purseloop-2026-12.xlsx');
    expect(await rowsOf(file)).toEqual([
      ['Date', 'Kind', 'Category', 'Where / From', 'Note', 'Amount', 'Currency'],
      ['46375', 'Expense', 'Groceries', 'Fish & <Chips>', 'Say "hi"; bye', '-0.10', 'EUR'],
      ['46374', 'Expense', 'Groceries', '=1+1', '-0.20', 'EUR'],
      ['46361', 'Expense', 'Groceries', '-500', 'JPY'],
      ['46357', 'Income', 'Salary', '1950.00', 'EUR'],
    ]);
    await app.toasts('Saved as purseloop-2026-12.xlsx');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());
  });

  it('saves a CSV file in the language of the app, where no text can run as a formula', async () => {
    await app.chooseLanguage('pt');
    await app.shows('Exportar');
    await open('Exportar');
    await answer('period=2026-12&size=500', DECEMBER);
    app.clickInSheet('CSV');
    await cardShows('purseloop-2026-12.csv');

    const bytes = new Uint8Array(await (await save()).arrayBuffer());

    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes).split('\r\n')).toEqual([
      'Data;Tipo;Categoria;Onde / De quem;Nota;Valor;Moeda',
      '2026-12-19;Despesa;Supermercado;Fish & <Chips>;"Say ""hi""; bye";-0,10;EUR',
      "2026-12-18;Despesa;Supermercado;;'=1+1;-0,20;EUR",
      '2026-12-05;Despesa;Supermercado;;;-500;JPY',
      '2026-12-01;Receita;Ordenado;;;1950,00;EUR',
      '',
    ]);
  });

  it('exports another month, a year or everything, however many pages it has', async () => {
    await open();
    await answer('period=2026-12&size=500', DECEMBER);
    app.clickInSheet('Previous month');
    await answer('period=2026-11&size=500', [entry('2026-11-02', '5.00')]);
    await cardShows('1 entry · Nov 2');

    app.clickInSheet('Year');
    await answer('period=2026&size=500', DECEMBER);
    await cardShows('purseloop-2026.xlsx');

    app.clickInSheet('Everything');
    await answer('size=500', [entry('2026-12-19', '10.00')], 'next');
    await answer('size=500&cursor=next', [entry('2019-01-05', '2.50')]);
    await cardShows('purseloop-everything.xlsx');
    expect(card()).toContain('2 entries · Jan 5, 2019 – Dec 19');
    expect(card()).toContain('€12.50');
  });

  it('leaves out shares of household expenses for now', async () => {
    await open();
    const share = {
      entryId: 'h1',
      spaceId: 'household-id',
      amount: '7.00',
      currency: 'EUR',
      date: '2026-12-20',
      categoryId: 'food',
      householdCategory: null,
      counterparty: null,
      description: null,
    };
    (await app.call(`${ENTRIES}?period=2026-12&size=500`)).flush({
      entries: DECEMBER,
      transfers: [],
      shares: [share],
      nextCursor: null,
    });

    await cardShows('4 entries · Dec 1 – Dec 19');
    expect(card()).toContain('Spent€0.30');
  });

  it('exports only the incomes', async () => {
    await open();
    await answer('period=2026-12&size=500', DECEMBER);

    app.clickInSheet('Incomes');

    await cardShows('purseloop-2026-12-incomes.xlsx');
    expect(card()).toContain('1 entry');
    expect(card()).not.toContain('Spent');
    expect(await rowsOf(await save())).toHaveLength(2);
  });

  it('has nothing to save for an empty month', async () => {
    await open();
    await answer('period=2026-12&size=500', []);

    await cardShows('0 entries');
    expect(main().disabled).toBe(true);
  });

  it('can try again when the entries do not load', async () => {
    await open();
    (await app.call(`${ENTRIES}?period=2026-12&size=500`)).flush(null, UNAVAILABLE);
    await cardShows('We could not load your entries.');
    expect(main().disabled).toBe(true);

    app.clickInSheet('Try again');

    await answer('period=2026-12&size=500', DECEMBER);
    await cardShows('4 entries');
  });

  describe('on a phone', () => {
    const share = vi.fn();

    beforeEach(async () => {
      share.mockReset();
      Object.assign(navigator, { share, canShare: () => true });
      const { matchMedia } = window;
      vi.stubGlobal('matchMedia', (query: string) =>
        query === '(pointer: coarse)' ? { matches: true } : matchMedia(query),
      );
      await open();
      await answer('period=2026-12&size=500', DECEMBER);
      await vi.waitFor(() => expect(main().disabled).toBe(false));
    });

    it('opens the share menu', async () => {
      share.mockResolvedValue(undefined);

      main().click();

      await vi.waitFor(() => expect(app.sheet()).toBeNull());
      expect(share.mock.calls[0][0].files[0].name).toBe('purseloop-2026-12.xlsx');
      expect(saved).toEqual([]);
    });

    it('stays open when the user closes the share menu', async () => {
      share.mockRejectedValue(new DOMException('', 'AbortError'));

      main().click();

      await vi.waitFor(() => expect(share).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(app.sheet()).not.toBeNull();
      expect(saved).toEqual([]);
    });

    it('downloads the file when sharing fails', async () => {
      share.mockRejectedValue(new DOMException('', 'NotAllowedError'));

      main().click();

      await app.toasts('Saved as purseloop-2026-12.xlsx');
      expect(saved).toHaveLength(1);
    });
  });
});

/** The filled cells of each row. The file is not compressed, so its sheet can be read as text. */
async function rowsOf(file: File): Promise<string[][]> {
  const content = new TextDecoder().decode(await file.arrayBuffer());
  const xml = /<worksheet.*<\/worksheet>/s.exec(content)![0];
  const sheet = new DOMParser().parseFromString(xml, 'application/xml');
  return Array.from(sheet.querySelectorAll('row'), (row) =>
    Array.from(row.querySelectorAll('c'), (cell) => cell.textContent!),
  );
}
