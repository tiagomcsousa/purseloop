import { HttpTestingController } from '@angular/common/http/testing';
import { AppHarness, UNAVAILABLE } from '../../testing/app-harness';

const CATEGORIES = [
  { id: 'c1', kind: 'EXPENSE', starterKey: 'GROCERIES', icon: 'CART', colour: 'AQUA' },
  { id: 'c2', kind: 'EXPENSE', starterKey: 'OTHER', icon: 'DOTS', colour: 'GREY' },
  { id: 'c3', kind: 'INCOME', starterKey: 'SALARY', icon: 'CASH', colour: 'GREEN' },
];
const SHOP = {
  id: 'e1',
  kind: 'EXPENSE',
  amount: '1234.50',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'c1',
  counterparty: 'Mercado Azul',
  description: 'Weekly shopping',
  payerId: null,
  paidFromSharedAccount: false,
  addedBy: null,
  locked: false,
  split: null,
};
const ENTRIES = '/api/spaces/space-id/entries';

describe('Entries', () => {
  let app: AppHarness;

  const list = (period: string) => app.call(`${ENTRIES}?period=${period}`);
  const page = (entries: object[], nextCursor: string | null = null) => ({
    entries,
    transfers: [],
    shares: [],
    nextCursor,
  });
  const saves = (http: HttpTestingController) =>
    http.match(({ method, url }) => method === 'POST' && url === ENTRIES);
  const save = () => vi.waitFor(() => app.http.expectOne({ method: 'POST', url: ENTRIES }));
  const days = () =>
    Array.from(app.page.querySelectorAll('pl-entry-list section'), (section) => ({
      day: app.text(section.querySelector('h3')).trim(),
      entries: Array.from(section.querySelectorAll('li'), (row) =>
        Array.from(row.querySelectorAll<HTMLElement>('strong, small, .amount'), app.text).join(' '),
      ),
    }));
  const saveButton = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;

  async function start(entries: object[] = [], nextCursor: string | null = null): Promise<void> {
    await app.startSignedIn();
    (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
    (await list('2026-12')).flush(page(entries, nextCursor));
    await app.shows(entries.length ? 'Mercado Azul' : 'Nothing here yet.');
  }

  async function openForm(button = 'Expense'): Promise<void> {
    app.click(button);
    await app.sheetShows('Groceries');
  }

  beforeEach(() => {
    // Late in the evening, so a UTC date would be the next day west of Greenwich.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 23, 30) });
    app = new AppHarness();
  });

  afterEach(() => {
    app.cleanUp();
    vi.useRealTimers();
  });

  describe('the list', () => {
    it('shows the entries of the current month by day', async () => {
      await start([
        { ...SHOP, id: 'e4', date: '2026-12-24', counterparty: null, description: null },
        { ...SHOP, id: 'e3', date: '2026-12-20', description: null },
        {
          ...SHOP,
          id: 'e2',
          kind: 'INCOME',
          categoryId: 'c3',
          amount: '2000.00',
          counterparty: null,
          description: 'Bonus',
        },
        SHOP,
      ]);

      await app.shows('December 2026');
      expect(days()).toEqual([
        { day: 'Thursday, December 24', entries: ['Groceries −€1,234.50'] },
        { day: 'Today', entries: ['Mercado Azul Groceries −€1,234.50'] },
        {
          day: 'Yesterday',
          entries: [
            'Salary Bonus +€2,000.00',
            'Mercado Azul Groceries · Weekly shopping −€1,234.50',
          ],
        },
      ]);
    });

    it('tells currencies with the same symbol apart', async () => {
      await start([
        { ...SHOP, currency: 'NOK' },
        { ...SHOP, id: 'e2', currency: 'SEK' },
      ]);

      await app.shows('NOK 1,234.50');
      await app.shows('SEK 1,234.50');
    });

    it('formats amounts and dates in Portuguese', async () => {
      await start([{ ...SHOP, amount: '12345.50', date: '2026-12-03' }]);

      await app.chooseLanguage('pt');

      // Dates change at once, but the texts only when their translation is loaded.
      await app.shows('Supermercado');
      expect(app.text()).toContain('dezembro de 2026');
      expect(days()).toEqual([
        {
          day: 'quinta-feira, 3 de dezembro',
          entries: ['Mercado Azul Supermercado · Weekly shopping −12 345,50 €'],
        },
      ]);
    });

    it('moves to earlier and later months', async () => {
      await start([SHOP]);

      await app.choosePeriod('November 2026');
      (await list('2026-11')).flush(page([]));
      await app.shows('November 2026');
      await app.shows('Nothing here yet.');

      await app.choosePeriod('December 2026');
      (await list('2026-12')).flush(page([SHOP]));
      await app.choosePeriod('January 2027');
      (await list('2027-01')).flush(page([]));
      await app.shows('January 2027');
    });

    it('says so when it cannot be loaded, and can try again', async () => {
      await app.startSignedIn();
      (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
      (await list('2026-12')).flush(null, UNAVAILABLE);
      await app.shows('We could not load your entries.');

      app.click('Try again');

      (await list('2026-12')).flush(page([SHOP]));
      await app.shows('Mercado Azul');
      expect(app.text()).not.toContain('We could not load your entries.');
    });

    it('loads more when its end is reached', async () => {
      await start([SHOP], 'cursor-1');
      app.http.expectNone(`${ENTRIES}?period=2026-12&cursor=cursor-1`);

      app.scrollTo('pl-entry-list .end');

      const next = await app.call(`${ENTRIES}?period=2026-12&cursor=cursor-1`);
      next.flush(page([{ ...SHOP, id: 'e0', counterparty: 'Second page' }]));
      await app.shows('Second page');
      expect(days()).toHaveLength(1);
      expect(app.page.querySelector('pl-entry-list .end')).toBeNull();
    });

    it('can try again when more entries cannot be loaded', async () => {
      await start([SHOP], 'cursor-1');
      app.scrollTo('pl-entry-list .end');
      (await app.call(`${ENTRIES}?period=2026-12&cursor=cursor-1`)).flush(null, UNAVAILABLE);
      await app.shows('We could not load more entries.');

      app.click('Try again');

      (await app.call(`${ENTRIES}?period=2026-12&cursor=cursor-1`)).flush(
        page([{ ...SHOP, id: 'e0', counterparty: 'Second page' }]),
      );
      await app.shows('Second page');
      await app.shows('Mercado Azul');
    });

    it('ignores a page that arrives after the month has changed', async () => {
      await start([SHOP], 'cursor-1');
      app.scrollTo('pl-entry-list .end');
      const late = await app.call(`${ENTRIES}?period=2026-12&cursor=cursor-1`);

      await app.choosePeriod('November 2026');
      (await list('2026-11')).flush(page([]));
      if (!late.cancelled) late.flush(page([{ ...SHOP, id: 'e0' }]));

      await app.shows('Nothing here yet.');
    });
  });

  describe('adding', () => {
    it('adds an expense with today as its date', async () => {
      await start();
      await openForm();
      expect(saveButton().disabled).toBe(true);

      app.clickInSheet('Groceries');
      app.type('Amount', '12,5');
      app.type('Where', ' Mercado Azul ');
      app.type('Note', 'Weekly shopping');
      await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
      saveButton().click();

      const call = await save();
      expect(call.request.body).toEqual({
        saveId: expect.any(String),
        kind: 'EXPENSE',
        amount: '12.5',
        currency: 'EUR',
        date: '2026-12-20',
        categoryId: 'c1',
        counterparty: ' Mercado Azul ',
        description: 'Weekly shopping',
      });
      call.flush(SHOP);

      (await list('2026-12')).flush(page([SHOP]));
      await app.shows('Mercado Azul');
      await app.toasts('Expense added');
      await vi.waitFor(() => expect(app.sheet()).toBeNull());
    });

    it('adds an income with its own categories', async () => {
      await start();
      app.click('Income');
      await app.sheetShows('Salary');
      expect(app.text(app.sheet())).not.toContain('Groceries');

      app.clickInSheet('Salary');
      app.type('Amount', '1.500');
      await app.sheetShows('Too many decimals for this currency.');
      app.type('Amount', '1500.00');
      app.type('From', 'Work');
      await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
      saveButton().click();

      const { body } = (await save()).request;
      expect(body).toMatchObject({ kind: 'INCOME', amount: '1500.00', counterparty: 'Work' });
    });

    it.each([
      ['1.234,56', '1234.56'],
      ['1,234.56', '1234.56'],
      ['12 345,6', '12345.6'],
      [',5', '0.5'],
      ['007', '7'],
    ])('reads the amount %s as %s', async (typed, sent) => {
      await start();
      await openForm();
      app.clickInSheet('Groceries');

      app.type('Amount', typed);
      await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
      saveButton().click();

      expect((await save()).request.body).toMatchObject({ amount: sent });
    });

    it.each([
      ['0,00', 'The amount must be above zero.'],
      ['-5', 'Type an amount, for example 12.50.'],
      ['1,23,4', 'Type an amount, for example 12.50.'],
      ['1,234', 'Too many decimals for this currency.'],
      ['1000000000000', 'This amount is too large.'],
    ])('explains why the amount %s cannot be saved', async (typed, message) => {
      await start();
      await openForm();
      app.clickInSheet('Groceries');

      app.type('Amount', typed);

      await app.sheetShows(message);
      expect(saveButton().disabled).toBe(true);
    });

    it('lets the currency decide how many decimals are allowed', async () => {
      await start();
      await openForm();
      app.clickInSheet('Groceries');
      app.type('Amount', '500,5');
      await vi.waitFor(() => expect(saveButton().disabled).toBe(false));

      app.type('Currency', 'JPY');

      await app.sheetShows('Too many decimals for this currency.');
      expect(saveButton().disabled).toBe(true);
    });

    it('accepts a future date and says in which month the entry is', async () => {
      await start();
      await openForm();
      app.clickInSheet('Groceries');
      app.type('Amount', '10');
      await app.chooseDate('2027-02-03');
      await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
      saveButton().click();

      const call = await save();
      expect(call.request.body).toMatchObject({ date: '2027-02-03' });
      call.flush({ ...SHOP, date: '2027-02-03' });

      await app.toasts('Expense added to February 2027');
    });

    describe('choosing the day', () => {
      const days = () => app.sheet()!.querySelector<HTMLElement>('pl-date-field')!;
      const chosen = () => days().querySelector('[aria-pressed="true"]')?.textContent?.trim();
      const calendar = () => app.sheet()!.querySelector<HTMLElement>('pl-day-calendar');
      const focused = (label: string) =>
        vi.waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe(label));
      const press = (key: string, shiftKey = false) =>
        document.activeElement!.dispatchEvent(
          new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }),
        );
      const openCalendar = async () => {
        await start();
        await openForm();
        await focused('Amount');
        app.click('Other day', days());
      };

      it('starts with today, and offers yesterday and other days', async () => {
        await start();
        await openForm();
        expect(chosen()).toBe('Today');

        app.click('Yesterday', days());
        await vi.waitFor(() => expect(chosen()).toBe('Yesterday'));

        await app.chooseDate('2026-12-12');
        await vi.waitFor(() => expect(chosen()).toBe('Dec 12'));

        await app.chooseDate('2025-12-12');
        await vi.waitFor(() => expect(chosen()).toBe('Dec 12, 2025'));
      });

      it('moves between days, weeks, months and years with the keyboard', async () => {
        await openCalendar();
        await focused('Sunday, December 20 2026');

        for (const [key, label] of [
          ['ArrowLeft', 'Saturday, December 19 2026'],
          ['ArrowDown', 'Saturday, December 26 2026'],
          ['Home', 'Monday, December 21 2026'],
          ['End', 'Sunday, December 27 2026'],
          ['ArrowUp', 'Sunday, December 20 2026'],
          ['PageDown', 'Wednesday, January 20 2027'],
          ['PageUp', 'Sunday, December 20 2026'],
        ]) {
          press(key);
          await focused(label);
        }
        press('PageUp', true);
        await focused('Saturday, December 20 2025');

        (document.activeElement as HTMLElement).click();

        await vi.waitFor(() => expect(chosen()).toBe('Dec 20, 2025'));
        await focused('Other day, Dec 20, 2025');
      });

      it('keeps the day when the calendar is closed without choosing', async () => {
        await openCalendar();
        await focused('Sunday, December 20 2026');
        press('ArrowLeft');
        await focused('Saturday, December 19 2026');

        press('Escape');

        await vi.waitFor(() => expect(calendar()).toBeNull());
        expect(app.sheet()).not.toBeNull();
        expect(chosen()).toBe('Today');
        await focused('Other day');
      });

      it('is translated, with weeks from Monday', async () => {
        await openCalendar();
        await focused('Sunday, December 20 2026');
        await app.chooseLanguage('pt');

        await vi.waitFor(() => expect(app.text(calendar())).toContain('dezembro de 2026'));
        const headers = calendar()!.querySelectorAll('[role="columnheader"]');
        expect(headers[0].getAttribute('aria-label')).toBe('segunda-feira');
        expect(headers[6].getAttribute('aria-label')).toBe('domingo');
      });
    });

    it('clears the category when the kind changes', async () => {
      await start();
      await openForm();
      app.clickInSheet('Groceries');
      app.type('Amount', '10');
      await vi.waitFor(() => expect(saveButton().disabled).toBe(false));

      app.clickInSheet('Income');
      await app.sheetShows('Salary');
      expect(saveButton().disabled).toBe(true);
      app.clickInSheet('Expense');
      await app.sheetShows('Groceries');

      expect(app.sheet()!.querySelector('[aria-pressed="true"]')?.textContent?.trim()).toBe(
        'Expense',
      );
      expect(saveButton().disabled).toBe(true);
    });

    it('sends the entry once when Save is tapped twice', async () => {
      await start();
      await openForm();
      app.clickInSheet('Groceries');
      app.type('Amount', '10');
      await vi.waitFor(() => expect(saveButton().disabled).toBe(false));

      const form = app.sheet()!.querySelector('form')!;
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      form.dispatchEvent(new Event('submit', { cancelable: true }));

      expect(saves(app.http)).toHaveLength(1);
      await vi.waitFor(() => expect(saveButton().disabled).toBe(true));
    });

    describe('while the list is loading', () => {
      const saveEntry = async () => {
        await openForm();
        app.type('Amount', '5');
        app.clickInSheet('Groceries');
        await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
        saveButton().click();
        return save();
      };
      const saved = (entry: object) => [entry, { status: 201, statusText: 'Created' }] as const;

      it('loads another month again when it was read before the save', async () => {
        await start();
        const saving = await saveEntry();
        app.clickInSheet('Close');
        await vi.waitFor(() => expect(app.sheet()).toBeNull());
        await app.choosePeriod('November 2026');
        const readBeforeTheSave = await list('2026-11');

        saving.flush(...saved({ ...SHOP, date: '2026-11-10' }));
        await app.toasts('Expense added');
        readBeforeTheSave.flush(page([]));

        (await list('2026-11')).flush(page([{ ...SHOP, date: '2026-11-10' }]));
        await app.shows('Mercado Azul');
      });

      it('shows both of two entries saved quickly after each other', async () => {
        await start();
        (await saveEntry()).flush(...saved(SHOP));
        const readBeforeTheSecondSave = await list('2026-12');
        await vi.waitFor(() => expect(app.sheet()).toBeNull());

        (await saveEntry()).flush(...saved({ ...SHOP, id: 'e2', counterparty: 'Café Sol' }));
        await vi.waitFor(() => expect(app.sheet()).toBeNull());
        readBeforeTheSecondSave.flush(page([SHOP]));

        (await list('2026-12')).flush(
          page([{ ...SHOP, id: 'e2', counterparty: 'Café Sol' }, SHOP]),
        );
        await app.shows('Café Sol');
      });
    });

    it('sends the same save ID when trying again, and a new one for the next entry', async () => {
      await start();
      const saveId = async () => {
        await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
        saveButton().click();
        const call = await save();
        return { call, id: call.request.body.saveId as string };
      };
      const fill = async () => {
        await openForm();
        app.clickInSheet('Groceries');
        app.type('Amount', '12.50');
      };
      await fill();
      const lost = await saveId();
      lost.call.error(new ProgressEvent('error'));
      await app.sheetShows('We could not save it.');

      app.type('Amount', '15');
      const retried = await saveId();
      expect(retried.id).toBe(lost.id);
      expect(retried.call.request.body.amount).toBe('15');
      retried.call.flush({ ...SHOP, amount: '15.00' });
      (await list('2026-12')).flush(page([{ ...SHOP, amount: '15.00' }]));
      await vi.waitFor(() => expect(app.sheet()).toBeNull());

      await fill();
      expect((await saveId()).id).not.toBe(lost.id);
    });

    it('shows an entry that was stored although its answer was lost', async () => {
      await start();
      await openForm();
      app.clickInSheet('Groceries');
      app.type('Amount', '1234.50');
      await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
      saveButton().click();
      (await save()).error(new ProgressEvent('error'));
      await app.sheetShows('We could not save it.');

      (await list('2026-12')).flush(page([SHOP]));

      await app.shows('Mercado Azul');
      expect(app.field('Amount').value).toBe('1234.50');
    });

    it('keeps what was typed when saving fails', async () => {
      await start();
      await openForm();
      app.clickInSheet('Groceries');
      app.type('Amount', '10');
      app.type('Where', 'Mercado Azul');
      await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
      saveButton().click();
      (await save()).flush(null, UNAVAILABLE);

      await app.sheetShows('We could not save it. Check your connection and try again.');
      expect(app.field('Amount').value).toBe('10');
      expect(app.field('Where').value).toBe('Mercado Azul');

      await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
      saveButton().click();
      (await save()).flush(
        { code: 'finance.category.not_found' },
        { status: 404, statusText: 'Not Found' },
      );
      await app.sheetShows('This category no longer exists. Choose another one.');
    });

    it('offers a floating button when the round buttons are off screen', async () => {
      await start();
      expect(app.page.querySelector('[aria-label="Add entry"]')).toBeNull();

      app.scrollPast('.actions');
      await vi.waitFor(() =>
        expect(app.page.querySelector('[aria-label="Add entry"]')).not.toBeNull(),
      );
      await openForm('Add entry');

      expect(app.text(app.sheet())).toContain('Income');
    });
  });
});
