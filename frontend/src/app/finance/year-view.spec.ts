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
});
const spent = (amount: string) => ({
  totals: [{ currency: 'EUR', spent: amount, earned: '0.00' }],
  categories: [{ categoryId: 'food', currency: 'EUR', spent: amount }],
});
const ENTRIES = '/api/spaces/space-id/entries';
const SUMMARY = '/api/spaces/space-id/summary';

describe('Year view', () => {
  let app: AppHarness;

  const title = () => app.text(app.page.querySelector('pl-period-picker h2')).trim();
  const shows = (expected: string) => vi.waitFor(() => expect(title()).toBe(expected));
  const option = (label: string) =>
    Array.from(app.page.querySelectorAll('pl-period-picker label'))
      .find((each) => each.textContent?.trim() === label)!
      .querySelector('input')!;
  const choose = (label: string) => option(label).click();

  async function answer(
    period: string,
    entries: object[] = [],
    amount = '10.00',
    nextCursor: string | null = null,
  ): Promise<void> {
    (await app.call(`${ENTRIES}?period=${period}`)).flush({ entries, nextCursor });
    (await app.call(`${SUMMARY}?period=${period}`)).flush(spent(amount));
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
    expect(option('Month').checked).toBe(true);

    choose('Year');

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
      app.click('Previous month');
      await answer('2026-11');

      openAgainIn(2027, 0);

      await shows('November 2026');
    });
  });

  it('moves between years', async () => {
    choose('Year');
    await answer('2026');

    app.click('Previous year');
    await answer('2025');
    await shows('2025');
    await app.shows('No entries in 2025.');

    app.click('Next year');
    await answer('2026');
    await shows('2026');
  });

  it('returns to the month it came from', async () => {
    app.click('Previous month');
    await answer('2026-11');
    choose('Year');
    await answer('2026');

    choose('Month');

    await answer('2026-11');
    await shows('November 2026');
  });

  it('returns to the same month of the year now shown', async () => {
    choose('Year');
    await answer('2026');
    app.click('Previous year');
    await answer('2025');

    choose('Month');

    await answer('2025-12');
    await shows('December 2025');
    app.click('Next month');
    await answer('2026-01');
  });

  it('keeps the category filter', async () => {
    app.page.querySelector<HTMLElement>('pl-summary .bars button')!.click();
    (await app.call(`${ENTRIES}?period=2026-12&categoryId=food`)).flush({
      entries: [],
      nextCursor: null,
    });

    choose('Year');

    (await app.call(`${ENTRIES}?period=2026&categoryId=food`)).flush({
      entries: [entry('march', '2026-03-19')],
      nextCursor: null,
    });
    (await app.call(`${SUMMARY}?period=2026`)).flush(spent('10.00'));
    await app.shows('Shop march');
    expect(app.page.querySelector('pl-summary .bars button')!.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('loads the rest of the year while scrolling', async () => {
    choose('Year');
    await answer('2026', [entry('march', '2026-03-19')], '20.00', 'next');
    await app.shows('Shop march');

    app.scrollTo('pl-entry-list .end');

    (await app.call(`${ENTRIES}?period=2026&cursor=next`)).flush({
      entries: [entry('january', '2026-01-19')],
      nextCursor: null,
    });
    await app.shows('Shop january');
  });

  it('never shows a late answer for the month in the year', async () => {
    app.click('Previous month');
    const lateEntries = await app.call(`${ENTRIES}?period=2026-11`);
    const lateSummary = await app.call(`${SUMMARY}?period=2026-11`);

    choose('Year');
    await answer('2026', [entry('march', '2026-03-19')]);

    expect(lateEntries.cancelled).toBe(true);
    expect(lateSummary.cancelled).toBe(true);
    await app.shows('Shop march');
  });

  it('names the month only for an entry outside the year', async () => {
    choose('Year');
    await answer('2026');

    for (const [date, message] of [
      ['2026-02-03', 'Expense added'],
      ['2027-02-03', 'Expense added to February 2027'],
    ]) {
      app.click('Expense');
      const counterparties = '/api/spaces/space-id/counterparties';
      await app.sheetShows('Groceries');
      app.http.match(counterparties).forEach((call) => call.flush([]));
      app.clickInSheet('Groceries');
      app.type('Amount', '5');
      app.type('Date', date);
      await vi.waitFor(() => {
        const save = app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
        expect(save.disabled).toBe(false);
        save.click();
      });
      const call = await vi.waitFor(() => app.http.expectOne({ method: 'POST', url: ENTRIES }));
      call.flush({ ...entry('new', date) });
      await app.toasts(message);
      await answer('2026');
      app.http.match(counterparties).forEach((each) => each.flush([]));
      await vi.waitFor(() => expect(app.sheet()).toBeNull());
    }
  });

  it('is translated', async () => {
    await app.chooseLanguage('pt');
    await shows('dezembro de 2026');

    choose('Ano');
    await answer('2026');

    await app.shows('Sem registos em 2026.');
    app.click('Ano anterior');
    await answer('2025');
  });
});
