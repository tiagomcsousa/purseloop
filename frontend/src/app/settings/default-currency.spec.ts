import { AppHarness, ME, UNAVAILABLE } from '../../testing/app-harness';

const SPACE = '/api/spaces/space-id';
const CATEGORIES = [
  { id: 'c1', kind: 'EXPENSE', starterKey: 'GROCERIES', icon: 'CART', colour: 'AQUA' },
];
const SUMMARY = {
  totals: [
    { currency: 'EUR', spent: '30.00', earned: '0.00' },
    { currency: 'GBP', spent: '24.00', earned: '0.00' },
  ],
  categories: [
    { kind: 'EXPENSE', categoryId: 'c1', currency: 'EUR', amount: '30.00' },
    { kind: 'EXPENSE', categoryId: 'c1', currency: 'GBP', amount: '24.00' },
  ],
};

describe('The default currency', () => {
  let app: AppHarness;

  const row = () =>
    Array.from(app.sheet()!.querySelectorAll<HTMLElement>('pl-settings-sheet button.row'))[0];
  const current = () => app.text(app.sheet()!.querySelector('.row small'));
  const listed = () =>
    Array.from(app.sheet()!.querySelectorAll<HTMLElement>('pl-currency-list [aria-pressed]'));
  const codeOf = (item: HTMLElement) => app.text(item.querySelector('small'));
  const openList = async () => {
    row().click();
    await vi.waitFor(() => expect(listed().length).toBeGreaterThan(0));
  };
  const choose = async (code: string) => {
    await openList();
    listed()
      .find((item) => codeOf(item) === code)!
      .click();
    await vi.waitFor(() => expect(listed()).toEqual([]));
  };
  const codes = (field: HTMLSelectElement) => Array.from(field.options, ({ value }) => value);
  const change = () =>
    vi.waitFor(() => app.http.expectOne({ method: 'PUT', url: `${SPACE}/default-currency` }));
  const bars = () => app.text(app.page.querySelector('pl-summary'));

  async function start(space: object = {}): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    (await app.call('/api/me')).flush({ ...ME, spaces: [{ ...ME.spaces[0], ...space }] });
    (await app.call(`${SPACE}/categories`)).flush(CATEGORIES);
    (await app.call(`${SPACE}/entries?period=2026-12`)).flush({
      entries: [],
      transfers: [],
      shares: [],
      nextCursor: null,
    });
    (await app.call(`${SPACE}/summary?period=2026-12`)).flush(SUMMARY);
    await app.shows('Nothing here yet.');
  }

  async function openSettings(): Promise<void> {
    app.click('Settings');
    await app.sheetShows('Default currency');
    // The sheet takes the focus once it is open, which could take it from the next step.
    await vi.waitFor(() => expect(app.sheet()!.contains(document.activeElement)).toBe(true));
  }

  async function closeSheet(): Promise<void> {
    app.clickInSheet('Close');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
  });

  afterEach(() => {
    app.cleanUp();
    vi.useRealTimers();
  });

  it('is where new entries and the summary start', async () => {
    await start({ defaultCurrency: 'GBP' });

    expect(bars()).toContain('£24.00');
    app.click('Expense');
    await app.sheetShows('Groceries');
    expect(app.field('Currency').value).toBe('GBP');
  });

  it('applies to the form and the summary without loading anything again', async () => {
    await start();
    await openSettings();
    expect(app.text(app.sheet())).toContain('Personal space');
    expect(current()).toBe('Euro');

    await choose('GBP');

    const call = await change();
    expect(call.request.body).toEqual({ currency: 'GBP' });
    call.flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(bars()).toMatch(/£24\.00.*\+ €30\.00/));
    expect(current()).toBe('British Pound');
    await vi.waitFor(() => expect(document.activeElement).toBe(row()));
    expect(app.http.match(() => true)).toEqual([]);

    await closeSheet();
    app.click('Expense');
    await app.sheetShows('Groceries');
    expect(app.field('Currency').value).toBe('GBP');
  });

  it('goes back to the old currency when the change fails', async () => {
    await start();
    await openSettings();
    await choose('GBP');
    expect(current()).toBe('British Pound');

    (await change()).flush(null, UNAVAILABLE);

    await app.toasts('We could not save it. Check your connection and try again.');
    await vi.waitFor(() => expect(current()).toBe('Euro'));
    expect(bars()).toContain('€30.00');
  });

  it('saves the last of several quick choices', async () => {
    await start();
    await openSettings();

    await choose('GBP');
    const first = await change();
    await choose('USD');
    await choose('CHF');
    first.flush(null, { status: 204, statusText: 'No Content' });

    const last = await change();
    expect(last.request.body).toEqual({ currency: 'CHF' });
    last.flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(current()).toBe('Swiss Franc'));
    expect(app.http.match(({ method }) => method === 'PUT')).toEqual([]);
  });

  it('is always offered, even when it is not a common one', async () => {
    await start({ defaultCurrency: 'ZAR' });
    await openSettings();
    await openList();
    expect(listed().map(codeOf)).toEqual(expect.arrayContaining(['EUR', 'ZAR']));
    await closeSheet();

    app.click('Expense');
    await app.sheetShows('Groceries');
    app.type('Currency', 'EUR');

    const picker = app.field('Currency') as HTMLSelectElement;
    await vi.waitFor(() => expect(codes(picker)).toContain('ZAR'));
    expect(picker.value).toBe('EUR');
  });

  it('can only be read by a member who is not an owner', async () => {
    await start({ role: 'MEMBER' });
    await openSettings();

    await app.sheetShows('Euro');
    expect(row()).toBeUndefined();
  });

  it('stays the same when the user goes back without choosing', async () => {
    await start();
    await openSettings();
    await openList();
    expect(
      listed()
        .filter((item) => item.ariaPressed === 'true')
        .map(codeOf),
    ).toEqual(['EUR']);

    app.clickInSheet('Back');

    await vi.waitFor(() => expect(current()).toBe('Euro'));
    expect(app.http.match(() => true)).toEqual([]);
  });
});
