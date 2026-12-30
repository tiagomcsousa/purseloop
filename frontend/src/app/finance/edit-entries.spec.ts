import { AppHarness, UNAVAILABLE } from '../../testing/app-harness';

const category = (id: string, kind: string, starterKey: string, archived = false) => ({
  id,
  kind,
  starterKey,
  name: null,
  icon: 'DOTS',
  colour: 'GREY',
  archived,
});
const CATEGORIES = [
  category('groceries', 'EXPENSE', 'GROCERIES'),
  category('transport', 'EXPENSE', 'TRANSPORT'),
  category('leisure', 'EXPENSE', 'LEISURE', true),
  category('health', 'EXPENSE', 'HEALTH', true),
  category('salary', 'INCOME', 'SALARY'),
];
const SHOP_DETAILS = {
  kind: 'EXPENSE',
  amount: '1234.50',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'groceries',
  counterparty: 'Mercado Azul',
  description: 'Weekly shopping',
};
const SHOP = {
  ...SHOP_DETAILS,
  id: 'e1',
  payerId: null,
  paidFromSharedAccount: false,
  addedBy: null,
  locked: false,
  split: null,
};
const BUS = {
  ...SHOP,
  id: 'e2',
  amount: '2.00',
  categoryId: 'transport',
  counterparty: 'Metro',
  description: null,
};
const ENTRIES = '/api/spaces/space-id/entries';
const NOT_FOUND = { status: 404, statusText: 'Not Found' };

describe('Editing entries', () => {
  let app: AppHarness;

  const list = (period = '2026-12') => app.call(`${ENTRIES}?period=${period}`);
  const page = (...entries: object[]) => ({ entries, transfers: [], shares: [], nextCursor: null });
  const row = (name: string) =>
    Array.from(app.page.querySelectorAll<HTMLButtonElement>('li button')).find((each) =>
      each.textContent!.includes(name),
    );
  const sent = (method: string, id = 'e1') =>
    vi.waitFor(() => app.http.expectOne({ method, url: `${ENTRIES}/${id}` }));
  const saveButton = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const offered = () =>
    Array.from(app.sheet()!.querySelectorAll('pl-category-picker button'), (each) =>
      app.text(each as HTMLElement).trim(),
    );
  const chosen = () =>
    app.text(app.sheet()!.querySelector('pl-category-picker [aria-pressed="true"]')).trim();
  const closed = () => vi.waitFor(() => expect(app.sheet()).toBeNull());

  async function start(...entries: object[]): Promise<void> {
    await app.startSignedIn();
    (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
    (await list()).flush(page(...entries));
    await vi.waitFor(() => expect(app.page.querySelector('li')).not.toBeNull());
  }

  async function open(name = 'Mercado Azul'): Promise<void> {
    row(name)!.focus();
    row(name)!.click();
    await app.sheetShows('Delete');
    await vi.waitFor(() => expect(app.sheet()!.contains(document.activeElement)).toBe(true));
  }

  async function save(): Promise<void> {
    await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
    saveButton().click();
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
  });

  afterEach(() => {
    app.cleanUp();
    vi.useRealTimers();
  });

  it('names each row with its title, amount and date', async () => {
    await start(SHOP);

    expect(row('Mercado Azul')!.getAttribute('aria-label')).toBe(
      'Expense, Mercado Azul, Groceries · Weekly shopping, −€1,234.50, Saturday, December 19',
    );
  });

  it('opens an entry filled in, and sends the same values when nothing changes', async () => {
    await start(SHOP);
    await app.chooseLanguage('pt');
    await app.shows('Supermercado');

    row('Mercado Azul')!.click();
    await app.sheetShows('Eliminar');

    expect(app.field('Valor').value).toBe('1234,50');
    expect(app.field('Moeda').value).toBe('EUR');
    expect(app.field('Onde').value).toBe('Mercado Azul');
    const day = app.sheet()!.querySelector<HTMLElement>('pl-date-field [aria-pressed="true"]');
    expect(app.text(day).trim()).toBe('Ontem');
    expect(app.field('Nota').value).toBe('Weekly shopping');
    expect(chosen()).toBe('Supermercado');
    await save();
    expect((await sent('PUT')).request.body).toEqual(SHOP_DETAILS);
  });

  it('saves a change and shows it', async () => {
    await start(SHOP, BUS);
    await open();

    app.type('Amount', '1000');
    await save();
    const call = await sent('PUT');
    expect(call.request.body).toEqual({ ...SHOP_DETAILS, amount: '1000' });
    const changed = { ...SHOP, amount: '1000.00' };
    call.flush(changed);

    (await list()).flush(page(changed, BUS));
    await app.shows('−€1,000.00');
    await app.toasts('Expense saved');
    await closed();
    await vi.waitFor(() => expect(document.activeElement).toBe(row('Mercado Azul')));
  });

  it('never replaces the category of the entry with a suggestion', async () => {
    await start({ ...SHOP, categoryId: 'transport' });
    await open();

    app.type('Where', 'Lidl');
    app.type('Amount', '5');
    await save();

    expect(chosen()).toBe('Transport');
    expect((await sent('PUT')).request.body).toMatchObject({ categoryId: 'transport' });
  });

  it('keeps offering the archived category of the entry, but no other', async () => {
    await start({ ...SHOP, categoryId: 'leisure' });
    await open();

    expect(offered()).toEqual(['Groceries', 'Transport', 'Leisure']);
    expect(chosen()).toBe('Leisure');

    app.clickInSheet('Income');
    await app.sheetShows('Salary');
    expect(offered()).toEqual(['Salary']);
    expect(saveButton().disabled).toBe(true);
  });

  it('stops at the first date that an entry can have', async () => {
    await start({ ...SHOP, date: '1900-01-15' });
    await open();

    app.clickInSheet('Other day, Jan 15, 1900');

    const month = (label: string) => app.field(label) as unknown as HTMLButtonElement;
    await vi.waitFor(() => expect(month('Previous month').disabled).toBe(true));
    expect(month('Next month').disabled).toBe(false);
  });

  it('says where an entry went when it moves to another month', async () => {
    await start(SHOP, BUS);
    await open();

    await app.chooseDate('2027-02-03');
    await save();
    (await sent('PUT')).flush({ ...SHOP, date: '2027-02-03' });

    (await list()).flush(page(BUS));
    await app.toasts('Expense moved to February 2027');
    await closed();
    await vi.waitFor(() => expect(document.activeElement).toBe(row('Metro')));
  });

  it('keeps the form when a change fails', async () => {
    await start(SHOP);
    await open();
    app.type('Amount', '7');
    await save();

    (await sent('PUT')).flush(null, UNAVAILABLE);

    await app.sheetShows('We could not save it.');
    expect(app.field('Amount').value).toBe('7');
    await save();
    await sent('PUT');
  });

  it('says so when the entry was deleted somewhere else, and loads the list again', async () => {
    await start(SHOP);
    await open();
    await save();

    (await sent('PUT')).flush({ code: 'finance.entry.not_found' }, NOT_FOUND);

    await app.sheetShows('This entry no longer exists. It may have been deleted somewhere else.');
    (await list()).flush(page());
    await app.shows('Nothing here yet.');
  });

  it('shows a change that was stored although its answer was lost', async () => {
    await start(SHOP);
    await open();
    app.type('Where', 'Metro');
    await save();

    (await sent('PUT')).error(new ProgressEvent('error'));

    await app.sheetShows('We could not save it.');
    (await list()).flush(page({ ...SHOP, counterparty: 'Metro' }));
    await vi.waitFor(() => expect(row('Metro')).toBeDefined());
    expect(app.field('Where').value).toBe('Metro');
  });

  it('sends a change once when Save is tapped twice', async () => {
    await start(SHOP);
    await open();

    const form = app.sheet()!.querySelector('form')!;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(app.http.match(({ method }) => method === 'PUT')).toHaveLength(1);
  });

  it('deletes an entry after a confirmation, and moves the focus to the next one', async () => {
    await start(SHOP, BUS);
    await open();

    app.clickInSheet('Delete');
    await app.sheetShows('Delete this entry? This cannot be undone.');
    app.http.expectNone({ method: 'DELETE' });
    app.clickInSheet('Yes, delete');
    app.clickInSheet('Yes, delete');

    (await sent('DELETE')).flush(null);
    (await list()).flush(page(BUS));
    await app.toasts('Expense deleted');
    await closed();
    await vi.waitFor(() => expect(document.activeElement).toBe(row('Metro')));
    expect(row('Mercado Azul')).toBeUndefined();
  });

  it('moves the focus to the message when the last entry is deleted', async () => {
    await start(SHOP);
    await open();
    app.clickInSheet('Delete');
    await app.sheetShows('Yes, delete');
    app.clickInSheet('Yes, delete');

    (await sent('DELETE')).flush(null);
    await closed();
    (await list()).flush(page());

    await vi.waitFor(() =>
      expect(document.activeElement?.textContent?.trim()).toBe('Nothing here yet.'),
    );
  });

  it('deletes nothing when the user cancels', async () => {
    await start(SHOP);
    await open();
    app.clickInSheet('Delete');
    await app.sheetShows('Yes, delete');

    app.clickInSheet('Cancel');

    await vi.waitFor(() => expect(saveButton()).not.toBeNull());
    await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe('Delete'));
    app.http.expectNone({ method: 'DELETE' });
  });

  it('removes an entry that was deleted although the answer was lost', async () => {
    await start(SHOP, BUS);
    await open();
    app.clickInSheet('Delete');
    await app.sheetShows('Yes, delete');
    app.clickInSheet('Yes, delete');

    (await sent('DELETE')).error(new ProgressEvent('error'));

    await app.sheetShows('We could not delete it.');
    (await list()).flush(page(BUS));
    await vi.waitFor(() => expect(row('Mercado Azul')).toBeUndefined());
  });

  it('keeps the form when deleting fails', async () => {
    await start(SHOP);
    await open();
    app.clickInSheet('Delete');
    await app.sheetShows('Yes, delete');
    app.clickInSheet('Yes, delete');

    (await sent('DELETE')).flush(null, UNAVAILABLE);

    await app.sheetShows('We could not delete it.');
    expect(app.field('Amount').value).toBe('1234.50');
    expect(row('Mercado Azul')).toBeDefined();
  });
});
