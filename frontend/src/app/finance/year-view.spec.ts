import { AppHarness } from '../../testing/app-harness';

const category = (id: string, kind: string, starterKey: string) => ({
  id,
  kind,
  starterKey,
  name: null,
  icon: 'DOTS',
  colour: 'GREY',
  archived: false,
});
const CATEGORIES = [
  category('food', 'EXPENSE', 'GROCERIES'),
  category('health', 'EXPENSE', 'HEALTH'),
];
const entry = (id: string, date: string) => ({
  id,
  kind: 'EXPENSE',
  amount: '10.00',
  currency: 'EUR',
  date,
  categoryId: 'food',
  counterparty: `Shop ${id}`,
  description: null,
  payerId: null,
  paidFromSharedAccount: false,
  addedBy: null,
  locked: false,
  split: null,
});
const spent = (amount: string) => ({
  totals: [{ currency: 'EUR', spent: amount, earned: '0.00' }],
  categories: [{ kind: 'EXPENSE', categoryId: 'food', currency: 'EUR', amount }],
});
const ENTRIES = '/api/spaces/space-id/entries';
const SUMMARY = '/api/spaces/space-id/summary';
const COUNTERPARTIES = '/api/spaces/space-id/counterparties';

describe('Year view', () => {
  let app: AppHarness;

  const title = () => app.text(app.page.querySelector('pl-period-picker h1')).trim();
  const shows = (expected: string) => vi.waitFor(() => expect(title()).toBe(expected));
  const picker = () => app.page.querySelector<HTMLElement>('pl-period-picker')!;
  const panel = () => picker().querySelector<HTMLElement>('[role=dialog]');
  const pressed = () => panel()?.querySelector('[aria-pressed="true"]')?.getAttribute('aria-label');

  async function answer(
    period: string,
    entries: object[] = [],
    amount = '10.00',
    nextCursor: string | null = null,
  ): Promise<void> {
    (await app.call(`${ENTRIES}?period=${period}`)).flush({
      entries,
      transfers: [],
      shares: [],
      nextCursor,
    });
    (await app.call(`${SUMMARY}?period=${period}`)).flush(spent(amount));
  }

  /** Fills in the open form and saves it. */
  async function addExpense(date: string, message: string): Promise<void> {
    await app.sheetShows('Groceries');
    app.clickInSheet('Groceries');
    app.type('Amount', '5');
    await app.chooseDate(date);
    await vi.waitFor(() => {
      const save = app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      expect(save.disabled).toBe(false);
      save.click();
    });
    const call = await vi.waitFor(() => app.http.expectOne({ method: 'POST', url: ENTRIES }));
    call.flush({ ...entry('new', date) });
    await app.toasts(message);
    await answer('2026');
    (await app.call(COUNTERPARTIES)).flush([]);
    await vi.waitFor(() => expect(app.sheet()).toBeNull());
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
    await app.startSignedIn();
    (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
    await answer('2026-12', [entry('december', '2026-12-19')]);
    await app.shows('Shop december');
  });

  afterEach(() => {
    app.http.verify();
    app.cleanUp();
    vi.useRealTimers();
  });

  it('starts with the month, and shows the summary and entries of its year', async () => {
    expect(title()).toBe('December 2026');

    await app.choosePeriod('All of 2026');

    await answer('2026', [entry('march', '2026-03-19'), entry('january', '2026-01-19')], '125.00');
    await shows('2026');
    await app.shows('€125.00');
    expect(
      Array.from(app.page.querySelectorAll('pl-entry-list h3'), (day) => day.textContent?.trim()),
    ).toEqual(['Thursday, March 19', 'Monday, January 19']);
  });

  describe('when the app is opened again in a new month', () => {
    const openAgainIn = (year: number, month: number) => {
      vi.setSystemTime(new Date(year, month, 2, 9));
      document.dispatchEvent(new Event('visibilitychange'));
    };

    it('shows the new month', async () => {
      openAgainIn(2027, 0);

      await answer('2027-01');
      await shows('January 2027');
    });

    it('stays in a month the user chose', async () => {
      await app.choosePeriod('November 2026');
      await answer('2026-11');

      openAgainIn(2027, 0);

      await shows('November 2026');
    });
  });

  it('moves between years', async () => {
    await app.choosePeriod('All of 2025');
    await answer('2025');
    await shows('2025');
    await app.shows('No entries in 2025.');

    await app.choosePeriod('February 2027');
    await answer('2027-02');
    await shows('February 2027');
  });

  describe('the calendar of months', () => {
    beforeEach(async () => {
      document.body.append(app.page);
      picker().querySelector('button')!.click();
      await vi.waitFor(() => expect(panel()).not.toBeNull());
    });

    afterEach(() => app.page.remove());

    it('starts at the selected month', async () => {
      expect(pressed()).toBe('December 2026');
      await vi.waitFor(() =>
        expect(document.activeElement?.getAttribute('aria-label')).toBe('December 2026'),
      );
    });

    it('closes with Escape and gives the focus back', async () => {
      panel()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      await vi.waitFor(() => expect(panel()).toBeNull());
      expect(document.activeElement).toBe(picker().querySelector('button'));
      expect(title()).toBe('December 2026');
    });

    it('closes when the user clicks somewhere else', async () => {
      app.page.querySelector<HTMLElement>('pl-entry-list')!.click();

      await vi.waitFor(() => expect(panel()).toBeNull());
    });
  });

  it('keeps the category filter', async () => {
    app.page.querySelector<HTMLElement>('pl-summary .bars button')!.click();
    (await app.call(`${ENTRIES}?period=2026-12&categoryId=food`)).flush({
      entries: [],
      transfers: [],
      shares: [],
      nextCursor: null,
    });

    await app.choosePeriod('All of 2026');

    (await app.call(`${ENTRIES}?period=2026&categoryId=food`)).flush({
      entries: [entry('march', '2026-03-19')],
      transfers: [],
      shares: [],
      nextCursor: null,
    });
    (await app.call(`${SUMMARY}?period=2026`)).flush(spent('10.00'));
    await app.shows('Shop march');
    expect(app.page.querySelector('pl-summary .bars button')!.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('loads the rest of the year while scrolling', async () => {
    await app.choosePeriod('All of 2026');
    await answer('2026', [entry('march', '2026-03-19')], '20.00', 'next');
    await app.shows('Shop march');

    app.scrollTo('pl-entry-list .end');

    (await app.call(`${ENTRIES}?period=2026&cursor=next`)).flush({
      entries: [entry('january', '2026-01-19')],
      transfers: [],
      shares: [],
      nextCursor: null,
    });
    await app.shows('Shop january');
  });

  it('never shows a late answer for the month in the year', async () => {
    await app.choosePeriod('November 2026');
    const lateEntries = await app.call(`${ENTRIES}?period=2026-11`);
    const lateSummary = await app.call(`${SUMMARY}?period=2026-11`);

    await app.choosePeriod('All of 2026');
    await answer('2026', [entry('march', '2026-03-19')]);

    expect(lateEntries.cancelled).toBe(true);
    expect(lateSummary.cancelled).toBe(true);
    await app.shows('Shop march');
  });

  it('names the month only for an entry outside the year', async () => {
    await app.choosePeriod('All of 2026');
    await answer('2026');

    app.click('Expense');
    // Saving would cancel this request if it were still open.
    (await app.call(COUNTERPARTIES)).flush([]);
    await addExpense('2026-02-03', 'Expense added');

    app.click('Expense');
    await addExpense('2027-02-03', 'Expense added to February 2027');
  });

  it('is translated', async () => {
    await app.chooseLanguage('pt');
    await app.shows('Exportar');
    await shows('dezembro de 2026');

    await app.choosePeriod('Todo o ano de 2026');
    await answer('2026');

    await app.shows('Sem registos em 2026.');
    await app.choosePeriod('novembro de 2025');
    await answer('2025-11');
  });
});
