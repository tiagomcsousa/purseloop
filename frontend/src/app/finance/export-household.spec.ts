import { TestRequest } from '@angular/common/http/testing';
import { AppHarness, ME, UNAVAILABLE } from '../../testing/app-harness';
import { csvLines, excelRows, SavedFiles } from '../../testing/saved-files';

const HOUSEHOLD = {
  id: 'household-id',
  type: 'HOUSEHOLD',
  role: 'MEMBER',
  defaultCurrency: 'EUR',
  name: 'Secret Street 5',
  displayName: 'Ana',
};
const member = (userId: string, displayName: string) => ({ userId, displayName, role: 'MEMBER' });
const ANA = member('user-id', 'Ana');
const BRUNO = member('bruno-id', 'Bruno');
const CARLA = member('carla-id', 'Carla');
const MEMBERS = [BRUNO, ANA, CARLA];
const category = (id: string, starterKey: string | null, name: string | null = null) => ({
  id,
  kind: 'EXPENSE',
  starterKey,
  name,
  icon: 'DOTS',
  colour: 'GREY',
  archived: false,
});
const CATEGORIES = [category('food', 'GROCERIES'), category('pets', null, 'Pets')];
const split = (method: string, shares: Record<string, string>) => ({
  method,
  shares: Object.entries(shares).map(([memberId, amount]) => ({
    memberId,
    amount,
    percentage: method === 'PERCENTAGE' ? '50' : null,
  })),
});
const expense = (
  id: string,
  amount: string,
  shares: Record<string, string>,
  more: object = {},
) => ({
  id,
  kind: 'EXPENSE',
  amount,
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'food',
  counterparty: null,
  description: null,
  payerId: 'bruno-id',
  paidFromSharedAccount: false,
  addedBy: 'bruno-id',
  split: split('EQUAL', shares),
  ...more,
});
const DECEMBER = [
  expense(
    'e5',
    '10.00',
    { 'bruno-id': '3.34', 'user-id': '3.33', 'carla-id': '3.33' },
    { counterparty: 'Mercado Azul', description: 'Dinner' },
  ),
  expense(
    'e4',
    '20.00',
    {},
    {
      payerId: 'user-id',
      split: split('EXACT', { 'user-id': '12.50', 'carla-id': '7.50' }),
    },
  ),
  expense(
    'e3',
    '80.00',
    {},
    {
      categoryId: 'pets',
      date: '2026-12-10',
      payerId: null,
      paidFromSharedAccount: true,
      split: split('PERCENTAGE', { 'bruno-id': '48.00', 'user-id': '32.00' }),
    },
  ),
  expense(
    'e2',
    '501',
    { 'bruno-id': '251', 'user-id': '250' },
    {
      currency: 'JPY',
      date: '2026-12-02',
    },
  ),
];
const TRANSFER = {
  id: 't1',
  fromId: 'user-id',
  toId: 'bruno-id',
  amount: '99.00',
  currency: 'EUR',
  date: '2026-12-19',
  addedBy: 'user-id',
};
const total = (currency: string, spent: string) => ({ currency, spent, earned: '0.00' });
const SUMMARY = { totals: [total('EUR', '110.00'), total('JPY', '501')], categories: [] };
const URL_OF_HOUSEHOLD = '/api/spaces/household-id';

describe('Household export', () => {
  let app: AppHarness;
  let saved: File[];

  const card = () => app.text(app.sheet()!.querySelector('.file'));
  const cardShows = (expected: string) => vi.waitFor(() => expect(card()).toContain(expected));
  const main = () => app.sheet()!.querySelector<HTMLButtonElement>('.main')!;
  const calls = (path: string) =>
    app.http
      .match(({ url }) => url === URL_OF_HOUSEHOLD + path)
      .filter(({ cancelled }) => !cancelled);
  const save = async () => {
    await vi.waitFor(() => expect(main().disabled).toBe(false));
    main().click();
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    return saved[0];
  };
  const page = async (
    query: string,
    entries: object[],
    nextCursor: string | null = null,
    transfers: object[] = [TRANSFER],
  ) =>
    (await app.call(`${URL_OF_HOUSEHOLD}/entries?${query}`)).flush({
      entries,
      transfers,
      shares: [],
      nextCursor,
    });

  async function answer(path: string, body: object): Promise<void> {
    await vi.waitFor(() => {
      const waiting = calls(path);
      expect(waiting).not.toEqual([]);
      waiting.forEach((call) => call.flush(body));
    });
  }

  /** Members and categories are loaded after the entries, so that nobody in them is unknown. */
  async function names(members: object[] = MEMBERS, formerMembers: object[] = []): Promise<void> {
    await answer('/categories', CATEGORIES);
    await answer('/members', members);
    await answer('/former-members', formerMembers);
  }

  async function start(): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    (await app.call('/api/me')).flush({ ...ME, spaces: [...ME.spaces, HOUSEHOLD] });
    await app.shows('Personal');
    app.click('Household');
    await answer('/members', [BRUNO, ANA]);
    await answer('/former-members', []);
    await app.answerHousehold(DECEMBER, CATEGORIES, SUMMARY, { transfers: [TRANSFER] });
    await app.shows('Spent together');
    // The header loads the members again when it appears.
    await answer('/members', [BRUNO, ANA]);
    await answer('/former-members', []);
  }

  async function open(label = 'Export'): Promise<void> {
    app.click(label);
    await vi.waitFor(() => expect(app.sheet()?.querySelector('.main')).toBeTruthy());
  }

  async function openWith(entries: object[], members: object[] = MEMBERS): Promise<void> {
    await start();
    await open();
    await page('period=2026-12&size=500', entries);
    await names(members);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    saved = new SavedFiles().all;
    app = new AppHarness();
  });
  afterEach(() => {
    app.cleanUp();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('has the totals of the household summary, without transfers or a choice of kind', async () => {
    await openWith(DECEMBER);

    await cardShows('purseloop-household-2026-12.xlsx');
    expect(card()).toContain('4 entries · Dec 2 – Dec 19');
    expect(card()).toContain('Spent together€110.00');
    expect(card()).toContain('Spent together¥501');
    expect(app.text(app.page.querySelector('pl-summary'))).toContain('€110.00');
    expect(card()).not.toContain('Earned');
    expect(app.text(app.sheet())).not.toContain('Incomes');
  });

  it('saves an Excel file with full amounts, who paid and the share of each person', async () => {
    await openWith(DECEMBER);

    expect(await excelRows(await save())).toEqual([
      [
        'Date',
        'Category',
        'Where',
        'Note',
        'Amount',
        'Currency',
        'Paid by',
        'Share of Bruno',
        'Share of Ana',
        'Share of Carla',
      ],
      [
        '46375',
        'Groceries',
        'Mercado Azul',
        'Dinner',
        '10.00',
        'EUR',
        'Bruno',
        '3.34',
        '3.33',
        '3.33',
      ],
      ['46375', 'Groceries', '', '', '20.00', 'EUR', 'Ana', '', '12.50', '7.50'],
      ['46366', 'Pets', '', '', '80.00', 'EUR', 'Shared account', '48.00', '32.00', ''],
      ['46358', 'Groceries', '', '', '501', 'JPY', 'Bruno', '251', '250', ''],
    ]);
    expect(saved[0].name).toBe('purseloop-household-2026-12.xlsx');
  });

  it('saves a CSV file in Portuguese', async () => {
    await start();
    await app.chooseLanguage('pt');
    await app.shows('Exportar');
    await open('Exportar');
    await page('period=2026-12&size=500', DECEMBER);
    await names();
    app.clickInSheet('CSV');
    await cardShows('purseloop-casa-2026-12.csv');
    expect(card()).toContain('Gasto em conjunto');

    expect(await csvLines(await save())).toEqual([
      'Data;Categoria;Onde;Nota;Valor;Moeda;Pago por;Parte de Bruno;Parte de Ana;Parte de Carla',
      '2026-12-19;Supermercado;Mercado Azul;Dinner;10,00;EUR;Bruno;3,34;3,33;3,33',
      '2026-12-19;Supermercado;;;20,00;EUR;Ana;;12,50;7,50',
      '2026-12-10;Pets;;;80,00;EUR;Conta conjunta;48,00;32,00;',
      '2026-12-02;Supermercado;;;501;JPY;Bruno;251;250;',
      '',
    ]);
  });

  it('has no column for a member without a share', async () => {
    await openWith([expense('e1', '5.00', { 'user-id': '5.00' })]);

    const [titles, row] = await excelRows(await save());

    expect(titles.slice(6)).toEqual(['Paid by', 'Share of Ana']);
    expect(row.slice(6)).toEqual(['Bruno', '5.00']);
  });

  it('exports another month, a year or everything, however many pages it has', async () => {
    await openWith(DECEMBER);
    app.clickInSheet('Previous month');
    await page('period=2026-11&size=500', [expense('e1', '5.00', { 'user-id': '5.00' })]);
    await names();
    await cardShows('purseloop-household-2026-11.xlsx');

    app.clickInSheet('Year');
    await page('period=2026&size=500', DECEMBER);
    await names();
    await cardShows('purseloop-household-2026.xlsx');

    app.clickInSheet('Everything');
    await page('size=500', DECEMBER.slice(0, 2), 'next');
    await page('size=500&cursor=next', DECEMBER.slice(2));
    await names();
    await cardShows('purseloop-household-everything.xlsx');
    expect(card()).toContain('4 entries');
    expect(card()).toContain('Spent together€110.00');
    expect(await excelRows(await save())).toHaveLength(5);
  });

  it('has nothing to save for a month with only transfers', async () => {
    await openWith([]);

    await cardShows('0 entries');
    expect(main().disabled).toBe(true);
  });

  it('waits for the name of someone who has just joined', async () => {
    await start();
    await open();
    await page('period=2026-12&size=500', DECEMBER);
    await answer('/categories', CATEGORIES);
    await answer('/former-members', []);
    await vi.waitFor(() => expect(calls('/entries')).toEqual([]));
    expect(main().disabled).toBe(true);

    await answer('/members', MEMBERS);

    expect((await excelRows(await save()))[0]).toContain('Share of Carla');
  });

  it('says that it is loading until the names are there', async () => {
    const spinner = () => app.sheet()!.querySelector('.file ion-spinner[aria-label="Loading"]');
    await start();
    await open();
    await page('period=2026-12&size=500', DECEMBER);
    await answer('/categories', CATEGORIES);
    await vi.waitFor(() => expect(spinner()).not.toBeNull());

    await answer('/members', MEMBERS);
    await answer('/former-members', []);

    await cardShows('4 entries');
    expect(spinner()).toBeNull();
  });

  it('asks for the names again when the period changes while they are on their way', async () => {
    const NEW = category('new', null, 'Garden');
    await start();
    await open();
    await page('period=2026-12&size=500', DECEMBER);
    const waiting: TestRequest[] = [];
    await vi.waitFor(() => {
      waiting.push(...['/members', '/former-members', '/categories'].flatMap(calls));
      expect(new Set(waiting.map(({ request }) => request.url)).size).toBe(3);
    });
    app.clickInSheet('Previous month');
    await page('period=2026-11&size=500', [
      expense('e1', '5.00', { 'carla-id': '5.00' }, { categoryId: 'new' }),
    ]);
    // The old answers come after the app has seen the new entries.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const buttonChanges: MutationRecord[] = [];
    const observer = new MutationObserver((records) => buttonChanges.push(...records));
    observer.observe(main(), { attributes: true, attributeFilter: ['disabled'] });

    waiting
      .filter(({ cancelled }) => !cancelled)
      .forEach((call) => {
        const { url } = call.request;
        if (url.endsWith('/former-members')) call.flush([]);
        else call.flush(url.endsWith('/members') ? [BRUNO, ANA] : CATEGORIES);
      });
    await answer('/categories', [...CATEGORIES, NEW]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(buttonChanges).toEqual([]);
    observer.disconnect();
    await answer('/members', MEMBERS);
    await answer('/former-members', []);

    const [titles, row] = await excelRows(await save());
    expect(titles.slice(7)).toEqual(['Share of Carla']);
    expect(row[1]).toBe('Garden');
  });

  it('can try again when the members do not load', async () => {
    await start();
    await open();
    await page('period=2026-12&size=500', DECEMBER);
    await answer('/categories', CATEGORIES);
    await answer('/former-members', []);
    await vi.waitFor(() => {
      const [call] = calls('/members');
      call.flush(null, UNAVAILABLE);
    });
    await cardShows('We could not load the members.');
    expect(main().disabled).toBe(true);

    app.clickInSheet('Try again');

    await answer('/members', MEMBERS);
    await cardShows('4 entries');
    await vi.waitFor(() => expect(main().disabled).toBe(false));
  });

  it('keeps people without a name and people with the same name apart', async () => {
    const shares = {
      'gone-2': '1.00',
      'gone-1': '2.00',
      'other-ana': '3.00',
      'user-id': '4.00',
      'bruno-id': '5.00',
      'odd-id': '6.00',
    };
    await openWith(
      [
        expense('e2', '21.00', shares, { payerId: 'gone-2' }),
        expense('e1', '1.00', { 'user-id': '1.00' }, { payerId: 'other-ana' }),
      ],
      [ANA, BRUNO, member('other-ana', 'Ana'), member('odd-id', 'Ana (2)')],
    );

    const rows = await excelRows(await save());

    expect(rows.map((row) => row.slice(6))).toEqual([
      [
        'Paid by',
        'Share of Ana',
        'Share of Bruno',
        'Share of Ana (3)',
        'Share of Ana (2)',
        'Share of Former member',
        'Share of Former member (2)',
      ],
      ['Former member (2)', '4.00', '5.00', '3.00', '6.00', '2.00', '1.00'],
      ['Ana (3)', '1.00', '', '', '', '', ''],
    ]);
  });

  it('waits for the name of someone who has just left', async () => {
    await start();
    await open();
    await page('period=2026-12&size=500', DECEMBER);
    await answer('/categories', CATEGORIES);
    await answer('/members', [BRUNO, ANA]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(main().disabled).toBe(true);
    await answer('/former-members', [{ userId: 'carla-id', displayName: 'Carla' }]);

    const [titles] = await excelRows(await save());

    expect(titles).toContain('Share of Carla');
  });

  it('calls someone without a name “Ex-membro” in Portuguese', async () => {
    await start();
    await app.chooseLanguage('pt');
    await app.shows('Exportar');
    await open('Exportar');
    await page('period=2026-12&size=500', [
      expense('e1', '5.00', { 'gone-1': '5.00' }, { payerId: 'gone-1' }),
    ]);
    await names();

    const rows = await excelRows(await save());

    expect(rows.map((row) => row.slice(6))).toEqual([
      ['Pago por', 'Parte de Ex-membro'],
      ['Ex-membro', '5.00'],
    ]);
  });

  it('is not confused by a member who is called “Shared account”', async () => {
    await openWith(
      [
        expense('e2', '5.00', { 'user-id': '5.00' }, { payerId: 'odd-id' }),
        expense(
          'e1',
          '5.00',
          { 'user-id': '5.00' },
          {
            payerId: null,
            paidFromSharedAccount: true,
          },
        ),
      ],
      [ANA, member('odd-id', 'Shared account')],
    );

    const rows = await excelRows(await save());

    expect(rows.slice(1).map((row) => row[6])).toEqual(['Shared account (2)', 'Shared account']);
  });

  describe('with names that look like something else', () => {
    const FORMULA = member('bruno-id', '=1+1');
    const MARKUP = member('carla-id', '<b> & "C, D"');
    const ENTRIES = [
      expense(
        'e1',
        '4.00',
        { 'bruno-id': '2.00', 'carla-id': '2.00' },
        {
          counterparty: '@shop',
          description: '+1',
        },
      ),
      expense('e0', '4.00', { 'bruno-id': '4.00' }, { payerId: 'carla-id' }),
    ];

    it('has no text in CSV that can run as a formula', async () => {
      await openWith(ENTRIES, [ANA, FORMULA, MARKUP]);
      app.clickInSheet('CSV');
      await cardShows('.csv');

      const lines = await csvLines(await save());

      expect(lines).toEqual([
        'Date,Category,Where,Note,Amount,Currency,Paid by,Share of =1+1,"Share of <b> & ""C, D"""',
        "2026-12-19,Groceries,'@shop,'+1,4.00,EUR,'=1+1,2.00,2.00",
        '2026-12-19,Groceries,,,4.00,EUR,"<b> & ""C, D""",4.00,',
        '',
      ]);
    });

    it('is still a well-formed Excel file', async () => {
      await openWith(ENTRIES, [ANA, FORMULA, MARKUP]);

      const [titles, first, second] = await excelRows(await save());

      expect(titles.slice(7)).toEqual(['Share of =1+1', 'Share of <b> & "C, D"']);
      expect(first[6]).toBe('=1+1');
      expect(second[6]).toBe('<b> & "C, D"');
    });
  });

  it('has room for more people than the alphabet has letters', async () => {
    const people = Array.from({ length: 25 }, (_, index) => member(`m${index}`, `Name ${index}`));
    const shares = Object.fromEntries(people.map(({ userId }) => [userId, '1.00']));
    await openWith([expense('e1', '25.00', shares, { payerId: 'm0' })], people);

    const file = await save();

    const content = new TextDecoder().decode(await file.arrayBuffer());
    expect(content).toContain('<c r="Z2"');
    expect(content).toContain('<c r="AF2"');
    expect(content).toContain('<autoFilter ref="A1:AF2"/>');
    expect((await excelRows(file))[1].slice(7)).toEqual(people.map(() => '1.00'));
  });
});
