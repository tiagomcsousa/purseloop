import { AppHarness, ME, UNAVAILABLE } from '../../testing/app-harness';

const HOUSEHOLD = {
  id: 'household-id',
  type: 'HOUSEHOLD',
  role: 'OWNER',
  defaultCurrency: 'EUR',
  name: 'Home',
  displayName: 'Ana',
};
const MEMBERS = [
  { userId: 'user-id', displayName: 'Ana', role: 'OWNER' },
  { userId: 'bruno-id', displayName: 'Bruno', role: 'MEMBER' },
];
const category = (id: string, starterKey: string) => ({
  id,
  kind: 'EXPENSE',
  starterKey,
  name: null,
  icon: 'DOTS',
  colour: 'GREY',
  archived: false,
});
const CATEGORIES = [category('food', 'GROCERIES'), category('bills', 'BILLS')];
const spent = (categoryId: string, amount: string, currency = 'EUR') => ({
  kind: 'EXPENSE',
  categoryId,
  currency,
  amount,
  householdCategory: null,
});
const DECEMBER = {
  totals: [
    { currency: 'EUR', spent: '100.00', earned: '0.00' },
    { currency: 'GBP', spent: '24.00', earned: '0.00' },
  ],
  categories: [spent('food', '75.00'), spent('bills', '25.00'), spent('bills', '24.00', 'GBP')],
};
const NOVEMBER = {
  totals: [{ currency: 'EUR', spent: '30.00', earned: '0.00' }],
  categories: [spent('bills', '30.00')],
};
const URL = '/api/spaces/household-id';
const DINNER = {
  id: 'e1',
  kind: 'EXPENSE',
  amount: '75.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'food',
  counterparty: 'Mercado Azul',
  description: null,
  payerId: 'bruno-id',
  paidFromSharedAccount: false,
  addedBy: 'bruno-id',
  locked: false,
  split: {
    method: 'EQUAL',
    shares: [
      { memberId: 'bruno-id', amount: '37.50' },
      { memberId: 'user-id', amount: '37.50' },
    ],
  },
};

describe('Household summary', () => {
  let app: AppHarness;

  const card = () => app.page.querySelector<HTMLElement>('main pl-summary')!;
  const centre = () =>
    Array.from(card().querySelectorAll<HTMLElement>('.centre > *'), (part) =>
      app.text(part).trim(),
    ).join(' ');
  const bars = () => Array.from(card().querySelectorAll<HTMLElement>('.bars button'));
  const names = () => bars().map((bar) => bar.getAttribute('aria-label'));
  const entries = async (query: string, found: object[] = [DINNER]) =>
    (await app.call(`${URL}/entries?${query}`)).flush({
      entries: found,
      transfers: [],
      shares: [],
      nextCursor: null,
    });
  const summary = (period: string) => app.call(`${URL}/summary?period=${period}`);

  async function open(): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    (await app.call('/api/me')).flush({ ...ME, spaces: [...ME.spaces, HOUSEHOLD] });
    await app.shows('Personal');
    app.click('Household');
    await vi.waitFor(() => {
      const calls = app.http.match(`${URL}/members`).filter(({ cancelled }) => !cancelled);
      expect(calls).not.toEqual([]);
      calls.forEach((call) => call.flush(MEMBERS));
    });
    // What the personal side asked for was cancelled by the switch.
    app.http.match(({ url }) => url.includes('/space-id/'));
  }

  async function start(): Promise<void> {
    await open();
    await app.answerHousehold([DINNER], CATEGORIES, DECEMBER);
    await app.shows('Spent together');
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
  });
  afterEach(() => {
    app.cleanUp();
    vi.useRealTimers();
  });

  it('shows what everyone spent, by category, with other currencies on their own', async () => {
    await start();

    expect(centre()).toBe('Spent together €100.00 + £24.00');
    expect(names()).toEqual(['Groceries, €75.00, 75%', 'Bills, €25.00, 25%']);
  });

  it('has nothing about incomes', async () => {
    await start();

    expect(app.text(card())).not.toContain('Earned');
    expect(app.text(card())).not.toContain('Balance');
  });

  it('is above the list, under the title of its month', async () => {
    await start();

    const order = Array.from(
      app.page.querySelectorAll('h1, h2, main pl-summary, pl-entry-row'),
      (element) =>
        /^H\d$/.test(element.tagName) ? app.text(element as HTMLElement).trim() : element.tagName,
    );
    expect(order).toEqual(['Household', 'December 2026', 'PL-SUMMARY', 'PL-ENTRY-ROW']);
  });

  it('limits the list to the category that is chosen, until it is chosen again', async () => {
    await start();

    bars()[0].click();

    await entries('period=2026-12&categoryId=food');
    await vi.waitFor(() => expect(centre()).toBe('Groceries €75.00 75%'));
    await app.shows('Mercado Azul');

    app.click('Clear filter: Groceries');

    await entries('period=2026-12');
    await vi.waitFor(() => expect(centre()).toBe('Spent together €100.00 + £24.00'));
  });

  it('can show another month or a whole year', async () => {
    await start();

    await app.choosePeriod('November 2026');
    await entries('period=2026-11', []);
    (await summary('2026-11')).flush(NOVEMBER);
    await vi.waitFor(() => expect(centre()).toBe('Spent together €30.00'));

    await app.choosePeriod('All of 2026');
    await entries('period=2026');
    (await summary('2026')).flush(DECEMBER);
    await vi.waitFor(() => expect(centre()).toBe('Spent together €100.00 + £24.00'));
  });

  it('is loaded again when the user comes back to the app', async () => {
    await start();

    document.dispatchEvent(new Event('visibilitychange'));

    await app.answerHousehold([DINNER], CATEGORIES, NOVEMBER);
    await vi.waitFor(() => expect(centre()).toBe('Spent together €30.00'));
  });

  it('makes way for the personal summary, without the category that was chosen', async () => {
    await start();
    bars()[0].click();
    await entries('period=2026-12&categoryId=food');

    app.click('Personal');

    (await app.call('/api/spaces/space-id/entries?period=2026-12')).flush({
      entries: [],
      transfers: [],
      shares: [],
      nextCursor: null,
    });
    (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
    (await app.call('/api/spaces/space-id/summary?period=2026-12')).flush({
      totals: [],
      categories: [],
    });
    await app.shows('Spent €0.00');
    expect(app.text()).not.toContain('Spent together');
    expect(app.page.querySelectorAll('pl-summary')).toHaveLength(1);
  });

  it('names the month of an expense that is saved outside the one on screen', async () => {
    await start();
    app.page.querySelector<HTMLElement>('pl-entry-row button')!.click();
    await app.sheetShows('Household expense');
    (await app.call(`${URL}/members`)).flush(MEMBERS);
    await app.sheetShows('Equally');
    app.type('Amount', '80');
    const save = app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    await vi.waitFor(() => expect(save.disabled).toBe(false));
    save.click();

    (await vi.waitFor(() => app.http.expectOne({ method: 'PUT' }))).flush({
      ...DINNER,
      date: '2027-02-03',
    });

    await app.toasts('Expense moved to February 2027');
  });

  it('says so when it cannot be loaded, and still shows the list', async () => {
    await open();
    await entries('period=2026-12');
    (await app.call(`${URL}/categories`)).flush(CATEGORIES);
    (await summary('2026-12')).flush(null, UNAVAILABLE);
    await app.shows('We could not load the summary.');
    await app.shows('Mercado Azul');

    app.click('Try again');

    (await summary('2026-12')).flush(DECEMBER);
    await vi.waitFor(() => expect(centre()).toBe('Spent together €100.00 + £24.00'));
  });

  it('is shown in Portuguese too', async () => {
    await start();

    await app.chooseLanguage('pt');

    await app.shows('Gasto em conjunto');
  });
});
