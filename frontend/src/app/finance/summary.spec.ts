import { AppHarness, UNAVAILABLE } from '../../testing/app-harness';

const CATEGORIES = [
  { id: 'housing', kind: 'EXPENSE', starterKey: 'HOUSING', icon: 'HOME', colour: 'BLUE' },
  { id: 'eating', kind: 'EXPENSE', starterKey: 'EATING_OUT', icon: 'RESTAURANT', colour: 'ORANGE' },
  { id: 'food', kind: 'EXPENSE', starterKey: 'GROCERIES', icon: 'CART', colour: 'AQUA' },
  { id: 'bills', kind: 'EXPENSE', starterKey: 'BILLS', icon: 'BOLT', colour: 'YELLOW' },
  { id: 'salary', kind: 'INCOME', starterKey: 'SALARY', icon: 'CASH', colour: 'GREEN' },
  { id: 'gifts', kind: 'INCOME', starterKey: 'GIFTS', icon: 'GIFT', colour: 'MAGENTA' },
];
const EMPTY = { totals: [], categories: [] };
const spent = (categoryId: string, amount: string, currency = 'EUR') => ({
  kind: 'EXPENSE',
  categoryId,
  currency,
  amount,
  householdCategory: null,
});
const earned = (categoryId: string, amount: string) => ({
  ...spent(categoryId, amount),
  kind: 'INCOME',
});
const DECEMBER = {
  totals: [{ currency: 'EUR', spent: '1000.00', earned: '1500.30' }],
  categories: [
    spent('housing', '749.00'),
    spent('food', '200.00'),
    spent('bills', '50.00'),
    spent('eating', '1.00'),
    earned('salary', '1200.30'),
    earned('gifts', '300.00'),
  ],
};
const SUMMARY = '/api/spaces/space-id/summary';
const ENTRIES = '/api/spaces/space-id/entries';
const ENTRY = {
  id: 'e1',
  kind: 'EXPENSE',
  amount: '200.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'food',
  counterparty: 'Mercado Azul',
  description: null,
  payerId: null,
  paidFromSharedAccount: false,
  addedBy: null,
  locked: false,
  split: null,
};

describe('Summary', () => {
  let app: AppHarness;

  const summary = (period = '2026-12') => app.call(`${SUMMARY}?period=${period}`);
  const entries = async (query = 'period=2026-12', found: object[] = [ENTRY]) =>
    (await app.call(`${ENTRIES}?${query}`)).flush({
      entries: found,
      transfers: [],
      shares: [],
      nextCursor: null,
    });
  const region = () => app.page.querySelector<HTMLElement>('pl-summary')!;
  const parts = (selector: string) =>
    Array.from(region().querySelectorAll<HTMLElement>(selector), (part) => app.text(part).trim());
  const centre = () => parts('.centre > *').join(' ');
  const figures = () => parts('.tabs button').join(' ');
  const show = async (figure: string) => {
    Array.from(region().querySelectorAll<HTMLElement>('.tabs button'))
      .find((tab) => app.text(tab).trim().startsWith(figure))!
      .click();
    await vi.waitFor(() => expect(parts('.centre small')[0]).toBe(figure));
  };
  const bars = () =>
    Array.from(region().querySelectorAll<HTMLElement>('.bars button'), (bar) =>
      bar.getAttribute('aria-label')!.replace(/\s/g, ' '),
    );
  const bar = (name: string) =>
    Array.from(region().querySelectorAll<HTMLElement>('.bars button')).find((each) =>
      each.getAttribute('aria-label')!.startsWith(name),
    )!;
  const slices = () => Array.from(region().querySelectorAll<SVGElement>('svg .slice'));

  async function start(data: object = DECEMBER): Promise<void> {
    await app.startSignedIn();
    (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
    await entries();
    (await summary()).flush(data);
    await app.shows('Spent');
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
  });

  afterEach(() => {
    app.cleanUp();
    vi.useRealTimers();
  });

  it('shows what was spent and earned, the exact balance and the share of each category', async () => {
    await start();

    expect(centre()).toBe('Spent €1,000.00');
    expect(figures()).toBe('Spent €1,000.00 Earned €1,500.30 Balance +€500.30');
    expect(bars()).toEqual([
      'Housing, €749.00, 75%',
      'Groceries, €200.00, 20%',
      'Bills, €50.00, 5%',
      'Eating out, €1.00, <1%',
    ]);
  });

  it('keeps the colour order in the donut, whatever the amounts', async () => {
    await start();

    expect(slices().map((slice) => slice.style.stroke)).toEqual([
      'var(--pl-category-blue)',
      'var(--pl-category-orange)',
      'var(--pl-category-aqua)',
      'var(--pl-category-yellow)',
    ]);
  });

  it('does not round large totals, and shows when more was spent than earned', async () => {
    await start({
      totals: [{ currency: 'EUR', spent: '1999999999999.98', earned: '0.01' }],
      categories: [spent('food', '1999999999999.98')],
    });

    expect(centre()).toBe('Spent €1,999,999,999,999.98');
    expect(figures()).toBe(
      'Spent €1,999,999,999,999.98 Earned €0.01 Balance −€1,999,999,999,999.97',
    );
    expect(bars()).toEqual(['Groceries, €1,999,999,999,999.98, 100%']);
  });

  it('shows other currencies as separate totals', async () => {
    await start({
      totals: [
        { currency: 'EUR', spent: '10.00', earned: '0.00' },
        { currency: 'GBP', spent: '24.00', earned: '5.00' },
      ],
      categories: [spent('food', '10.00'), spent('food', '24.00', 'GBP')],
    });

    expect(centre()).toBe('Spent €10.00 + £24.00');
    expect(figures()).toBe('Spent €10.00 Earned €0.00 Balance −€10.00');
    expect(bars()).toEqual(['Groceries, €10.00, 100%']);

    await show('Earned');
    expect(centre()).toBe('Earned €0.00 + £5.00');
    await app.shows('No incomes in EUR.');

    await show('Balance');
    expect(centre()).toBe('Balance −€10.00 −£19.00');
  });

  it('lists the other currencies when there are too many for the donut', async () => {
    const totals = (currency: string) => ({ currency, spent: '2.00', earned: '3.00' });
    await start({ totals: ['CHF', 'EUR', 'GBP', 'USD'].map(totals), categories: [] });

    expect(centre()).toBe('Spent €2.00 + 3 currencies');
    await app.shows('Also spent: CHF 2.00 · £2.00 · $2.00');
    await show('Balance');
    await app.shows('Other balances: +CHF 1.00 · +£1.00 · +$1.00');
  });

  it('shows the incomes by category', async () => {
    await start();

    await show('Earned');

    expect(centre()).toBe('Earned €1,500.30');
    expect(bars()).toEqual(['Salary, €1,200.30, 80%', 'Gifts, €300.00, 20%']);
    expect(slices()).toHaveLength(2);

    bar('Gifts').click();

    await entries('period=2026-12&categoryId=gifts', []);
    await vi.waitFor(() => expect(centre()).toBe('Gifts €300.00 20%'));
  });

  it('shows how much of what was earned is left', async () => {
    await start();

    await show('Balance');

    expect(centre()).toBe('Balance +€500.30 33% of earned');
    expect(parts('dt, dd').filter(Boolean)).toEqual(['Earned', '€1,500.30', 'Spent', '€1,000.00']);
    expect(slices()).toHaveLength(2);
    expect(bars()).toEqual([]);
  });

  it('shows everything again when switching to another figure', async () => {
    await start();
    bar('Groceries').click();
    await entries('period=2026-12&categoryId=food');

    await show('Balance');

    await entries();
  });

  it('still shows the totals when nothing is in the main currency', async () => {
    await start({
      totals: [{ currency: 'GBP', spent: '24.00', earned: '0.00' }],
      categories: [spent('food', '24.00', 'GBP')],
    });

    expect(centre()).toBe('Spent €0.00 + £24.00');
    await app.shows('No expenses in EUR.');
  });

  it('says so when there are no expenses', async () => {
    await start(EMPTY);

    expect(centre()).toBe('Spent €0.00');
    await app.shows('No expenses yet.');
    expect(slices()).toEqual([]);
  });

  it('shows one category when its bar is chosen, and everything when chosen again', async () => {
    await start();

    bar('Groceries').click();

    await entries('period=2026-12&categoryId=food');
    await vi.waitFor(() => expect(centre()).toBe('Groceries €200.00 20%'));
    expect(bar('Groceries').getAttribute('aria-pressed')).toBe('true');
    expect(bar('Housing').getAttribute('aria-pressed')).toBe('false');

    bar('Groceries').click();

    await entries();
    await vi.waitFor(() => expect(centre()).toBe('Spent €1,000.00'));
  });

  it('can be filtered from the donut and cleared above the entries', async () => {
    await start();

    slices()[2].dispatchEvent(new Event('click', { bubbles: true }));
    await entries('period=2026-12&categoryId=food');
    await app.shows('Mercado Azul');

    app.click('Clear filter: Groceries');

    await entries();
    await vi.waitFor(() => expect(centre()).toBe('Spent €1,000.00'));
  });

  it('keeps the filter in another month that has the category, and clears it otherwise', async () => {
    await start();
    bar('Groceries').click();
    await entries('period=2026-12&categoryId=food');

    await app.choosePeriod('November 2026');
    await entries('period=2026-11&categoryId=food');
    (await summary('2026-11')).flush({
      totals: [{ currency: 'EUR', spent: '30.00', earned: '0.00' }],
      categories: [spent('food', '30.00')],
    });
    await vi.waitFor(() => expect(centre()).toBe('Groceries €30.00 100%'));

    await app.choosePeriod('October 2026');
    (await summary('2026-10')).flush(EMPTY);

    await entries('period=2026-10', []);
    await vi.waitFor(() => expect(centre()).toBe('Spent €0.00'));
  });

  it('is up to date after an entry is added, without disappearing in the meantime', async () => {
    await start();
    app.click('Expense');
    await app.sheetShows('Groceries');
    app.clickInSheet('Groceries');
    app.type('Amount', '5');
    const save = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    await vi.waitFor(() => expect(save().disabled).toBe(false));
    save().click();
    (await vi.waitFor(() => app.http.expectOne({ method: 'POST', url: ENTRIES }))).flush(ENTRY);

    const again = await summary();
    expect(centre()).toBe('Spent €1,000.00');
    again.flush({
      totals: [{ currency: 'EUR', spent: '1005.00', earned: '1500.30' }],
      categories: [spent('food', '1005.00')],
    });

    await vi.waitFor(() => expect(centre()).toBe('Spent €1,005.00'));
  });

  it('says so when it cannot be loaded, and can try again', async () => {
    await app.startSignedIn();
    (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
    await entries();
    (await summary()).flush(null, UNAVAILABLE);
    await app.shows('We could not load the summary.');
    await app.shows('Mercado Azul');

    app.click('Try again');

    (await summary()).flush(DECEMBER);
    await vi.waitFor(() => expect(centre()).toBe('Spent €1,000.00'));
  });

  it('can show every category of a long list on a phone', async () => {
    await start();

    app.click('All categories (4)');

    await app.shows('Show less');
  });

  it('follows the language', async () => {
    await start();

    await app.chooseLanguage('pt');

    await vi.waitFor(() => expect(centre()).toBe('Gasto 1000,00 €'));
    expect(bars()[0]).toBe('Habitação, 749,00 €, 75%');
  });
});
