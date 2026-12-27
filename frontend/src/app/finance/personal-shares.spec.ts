import { AppHarness, ME, UNAVAILABLE } from '../../testing/app-harness';

const HOUSEHOLD = {
  id: 'household-id',
  type: 'HOUSEHOLD',
  role: 'MEMBER',
  defaultCurrency: 'EUR',
  name: 'Home',
  displayName: 'Ana',
};
const MEMBERS = [
  { userId: 'bruno-id', displayName: 'Bruno', role: 'OWNER' },
  { userId: 'user-id', displayName: 'Ana', role: 'MEMBER' },
];
const category = (id: string, starterKey: string | null, name: string | null = null) => ({
  id,
  kind: 'EXPENSE',
  starterKey,
  name,
  icon: 'DOTS',
  colour: 'GREY',
  archived: false,
});
const CATEGORIES = [category('food', 'GROCERIES', 'My groceries'), category('bills', 'BILLS')];
const HOUSEHOLD_CATEGORIES = [
  category('shared-food', 'GROCERIES', 'Food at home'),
  category('pets', null, 'Pets'),
];
const PETS = { name: 'Pets', icon: 'PAW', colour: 'RED' };
const PERSONAL = '/api/spaces/space-id';
const SHARED = '/api/spaces/household-id';
const ENTRY = {
  id: 'e3',
  kind: 'EXPENSE',
  amount: '3.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'food',
  counterparty: 'Bakery',
  description: null,
  payerId: null,
  addedBy: null,
  locked: false,
  split: null,
};
const share = (entryId: string, changes: object = {}) => ({
  entryId,
  spaceId: 'household-id',
  amount: '5.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'food',
  householdCategory: null,
  counterparty: 'Mercado Azul',
  description: 'Dinner',
  ...changes,
});
const PET_SHARE = share('e1', {
  amount: '15.00',
  categoryId: 'pets',
  householdCategory: PETS,
  counterparty: null,
  description: null,
});
const TRANSFER = {
  id: 'e2',
  fromId: 'user-id',
  toId: 'bruno-id',
  amount: '20.00',
  currency: 'EUR',
  date: '2026-12-19',
  addedBy: 'bruno-id',
  locked: false,
};
const DINNER = {
  id: 'e4',
  kind: 'EXPENSE',
  amount: '10.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'shared-food',
  counterparty: 'Mercado Azul',
  description: 'Dinner',
  payerId: 'bruno-id',
  addedBy: 'bruno-id',
  locked: false,
  split: {
    method: 'EQUAL',
    shares: [
      { memberId: 'bruno-id', amount: '5.00', percentage: null },
      { memberId: 'user-id', amount: '5.00', percentage: null },
    ],
  },
};
const spent = (categoryId: string, amount: string, householdCategory: object | null = null) => ({
  kind: 'EXPENSE',
  categoryId,
  currency: 'EUR',
  amount,
  householdCategory,
});
const SUMMARY = {
  totals: [{ currency: 'EUR', spent: '23.00', earned: '0.00' }],
  categories: [spent('pets', '15.00', PETS), spent('food', '8.00')],
};
const page = (changes: object = {}) => ({
  entries: [],
  transfers: [],
  shares: [],
  nextCursor: null,
  ...changes,
});
const EVERYTHING = page({
  entries: [ENTRY],
  transfers: [TRANSFER],
  shares: [share('e4'), PET_SHARE],
});

describe('Shares in the personal space', () => {
  let app: AppHarness;

  const rows = () =>
    Array.from(app.page.querySelectorAll<HTMLElement>('pl-entry-list li'), (row) =>
      app.text(row).trim(),
    );
  const labels = (selector: string) =>
    Array.from(app.page.querySelectorAll(selector), (each) => each.getAttribute('aria-label'));
  const openShare = () => app.page.querySelector<HTMLElement>('pl-share-row button')!.click();
  const saveButton = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const request = (method: string, url: string) =>
    vi.waitFor(() => app.http.expectOne({ method, url }));
  const entries = async (body: object, query = 'period=2026-12') =>
    (await app.call(`${PERSONAL}/entries?${query}`)).flush(body);
  const summary = async (body: object = SUMMARY) =>
    (await app.call(`${PERSONAL}/summary?period=2026-12`)).flush(body);

  async function answerMembers(): Promise<void> {
    await vi.waitFor(() => {
      const calls = app.http.match(`${SHARED}/members`).filter(({ cancelled }) => !cancelled);
      expect(calls).not.toEqual([]);
      calls.forEach((call) => call.flush(MEMBERS));
    });
  }

  async function start(first: object = EVERYTHING, isMember = true): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    const spaces = isMember ? [...ME.spaces, HOUSEHOLD] : ME.spaces;
    (await app.call('/api/me')).flush({ ...ME, spaces });
    (await app.call(`${PERSONAL}/categories`)).flush(CATEGORIES);
    await entries(first);
    await summary();
    if (isMember) {
      await answerMembers();
      (await app.call(`${SHARED}/positions`)).flush([]);
    }
    await app.shows('Spent €23.00');
    await vi.waitFor(() => expect(rows()).not.toEqual([]));
  }

  async function openDinner(): Promise<void> {
    openShare();
    (await request('GET', `${SHARED}/entries/e4`)).flush(DINNER);
    (await app.call(`${SHARED}/categories`)).flush(HOUSEHOLD_CATEGORIES);
    await answerMembers();
    await app.sheetShows('Equally');
    await app.sheetShows('Food at home');
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
  });
  afterEach(() => {
    app.cleanUp();
    vi.useRealTimers();
  });

  it('are listed with entries and own transfers, newest first', async () => {
    await start();

    await vi.waitFor(() => expect(rows()[2]).toContain('You paid Bruno'));
    expect(rows()[0]).toMatch(/^Mercado Azul\s*My groceries · Dinner\s*−€5\.00$/);
    expect(rows()[1]).toContain('Bakery');
    expect(rows()[3]).toMatch(/^Pets\s*−€15\.00$/);
  });

  it('have a household mark, also for screen readers', async () => {
    await start();

    expect(app.page.querySelectorAll('pl-share-row .mark')).toHaveLength(2);
    expect(app.page.querySelector('pl-entry-row .mark')).toBeNull();
    expect(labels('pl-share-row button')).toEqual([
      'Your share of a household expense, Mercado Azul, My groceries · Dinner, −€5.00, Saturday, December 19',
      'Your share of a household expense, Pets, −€15.00, Saturday, December 19',
    ]);
  });

  it('continue in the right order on the next page', async () => {
    await start({ ...page({ shares: [share('e4')] }), nextCursor: 'next' });
    app.scrollTo('.end');
    await entries(
      page({ entries: [ENTRY], transfers: [TRANSFER], shares: [PET_SHARE] }),
      'period=2026-12&cursor=next',
    );

    await vi.waitFor(() => expect(rows()).toHaveLength(4));
    expect(rows()[0]).toContain('Mercado Azul');
    expect(rows()[1]).toContain('Bakery');
    expect(rows()[2]).toContain('You paid');
    expect(rows()[3]).toContain('Pets');
  });

  it('can be filtered by a category that the household created', async () => {
    await start();
    expect(labels('pl-summary .bars button')).toEqual([
      'Pets, household category, €15.00, 65%',
      'My groceries, €8.00, 35%',
    ]);
    expect(app.page.querySelectorAll('pl-summary .bars .mark')).toHaveLength(1);

    app.page.querySelector<HTMLElement>('pl-summary .bars button')!.click();

    await entries(page({ shares: [PET_SHARE] }), 'period=2026-12&categoryId=pets');
    await vi.waitFor(() => expect(rows()).toHaveLength(1));
    app.click('Clear filter: Pets, household category');
    await entries(EVERYTHING);
    await vi.waitFor(() => expect(rows()).toHaveLength(4));
  });

  it('never offer the categories of the household for personal entries', async () => {
    await start();
    app.click('Expense');
    await app.sheetShows('My groceries');
    expect(app.text(app.sheet())).not.toContain('Pets');
    app.clickInSheet('Close');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());

    app.click('Categories');
    await app.sheetShows('My groceries');
    expect(app.text(app.sheet())).not.toContain('Pets');
  });

  it('open the household expense, and saving it loads the personal space again', async () => {
    await start();
    await openDinner();
    expect(app.text(app.sheet())).toContain('Household expense');
    expect(app.text(app.sheet())).toContain('Added by Bruno');
    expect(app.text(app.sheet())).not.toContain('My groceries');

    app.type('Amount', '30');
    await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
    saveButton().click();

    const save = await request('PUT', `${SHARED}/entries/e4`);
    expect(save.request.body).toMatchObject({
      amount: '30',
      categoryId: 'shared-food',
      payerId: 'bruno-id',
      split: { method: 'EQUAL', memberIds: ['bruno-id', 'user-id'] },
    });
    save.flush({ ...DINNER, amount: '30.00' });
    await app.toasts('Expense saved');
    await entries(page({ shares: [share('e4', { amount: '15.00' })] }));
    await summary({
      totals: [{ currency: 'EUR', spent: '18.00', earned: '0.00' }],
      categories: [spent('food', '18.00')],
    });
    await app.shows('Spent €18.00');
    await vi.waitFor(() => expect(rows()[0]).toContain('−€15.00'));
  });

  it('are gone after the expense is deleted', async () => {
    await start();
    await openDinner();
    app.clickInSheet('Delete');
    await app.sheetShows('Delete this entry?');
    app.clickInSheet('Yes, delete');

    (await request('DELETE', `${SHARED}/entries/e4`)).flush(null);
    await entries(page({ entries: [ENTRY] }));
    await vi.waitFor(() => expect(rows()).toHaveLength(1));
  });

  it('can try again when the expense cannot be loaded', async () => {
    await start();
    openShare();
    (await request('GET', `${SHARED}/entries/e4`)).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not load your entries.');
    app.clickInSheet('Try again');

    (await request('GET', `${SHARED}/entries/e4`)).flush(DINNER);
    await vi.waitFor(() => expect(app.field('Amount').value).toBe('10.00'));
  });

  it('say so when another member has just deleted the expense', async () => {
    await start();
    openShare();
    (await request('GET', `${SHARED}/entries/e4`)).flush(
      { code: 'finance.entry.not_found' },
      { status: 404, statusText: 'Not Found' },
    );

    await app.sheetShows('This entry no longer exists.');
    await entries(page({ entries: [ENTRY] }));
    await vi.waitFor(() => expect(rows()).toHaveLength(1));
  });

  it('are read-only for a former member', async () => {
    await start(page({ shares: [share('e4')] }), false);

    expect(rows()[0]).toContain('Mercado Azul');
    expect(rows()[0]).toContain('Your share of a household expense');
    expect(app.page.querySelector('pl-share-row button')).toBeNull();
  });

  it('are next to own transfers, which open the sheet of the household', async () => {
    await start();
    app.page.querySelector<HTMLElement>('pl-transfer-row button')!.click();
    await app.sheetShows('Transfer');
    await answerMembers();
    await vi.waitFor(() => expect(app.field('Amount').value).toBe('20.00'));
    app.type('Amount', '25');
    await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
    saveButton().click();

    (await request('PUT', `${SHARED}/transfers/e2`)).flush({ ...TRANSFER, amount: '25.00' });
    await entries(page({ transfers: [{ ...TRANSFER, amount: '25.00' }] }));
    await vi.waitFor(() => expect(rows()[0]).toContain('€25.00'));
  });

  it('are next to own transfers to and from the shared account', async () => {
    const transfers = [
      { ...TRANSFER, id: 'e3', toId: null, toSharedAccount: true },
      { ...TRANSFER, fromId: null, fromSharedAccount: true, toId: 'user-id' },
    ];
    await start(page({ transfers }));

    expect(rows()[0]).toContain('You added to the shared account');
    expect(rows()[1]).toContain('You took out of the shared account');
  });

  it('open an expense that the shared account paid', async () => {
    await start();
    openShare();
    const paidByAccount = { ...DINNER, payerId: null, paidFromSharedAccount: true };
    (await request('GET', `${SHARED}/entries/e4`)).flush(paidByAccount);
    (await app.call(`${SHARED}/categories`)).flush(HOUSEHOLD_CATEGORIES);
    await answerMembers();
    await app.sheetShows('Shared account');

    const payer = Array.from(
      app.sheet()!.querySelectorAll<HTMLElement>('pl-member-picker button'),
    ).find((button) => button.getAttribute('aria-pressed') === 'true');
    expect(app.text(payer!)).toContain('Shared account');
  });

  it('are loaded again when the user returns to the app', async () => {
    await start();
    document.dispatchEvent(new Event('visibilitychange'));

    await entries(page({ shares: [share('e4', { amount: '7.00' })] }));
    await summary({
      totals: [{ currency: 'EUR', spent: '7.00', earned: '0.00' }],
      categories: [spent('food', '7.00')],
    });
    await app.call(`${SHARED}/positions`);
    await app.shows('Spent €7.00');
    await vi.waitFor(() => expect(rows()[0]).toContain('−€7.00'));
  });

  it('are next to transfers with someone who joined while the user was away', async () => {
    await start();
    document.dispatchEvent(new Event('visibilitychange'));

    await entries(page({ transfers: [{ ...TRANSFER, fromId: 'carla-id', toId: 'user-id' }] }));
    await vi.waitFor(() => expect(rows()[0]).toContain('Someone paid you'));
    (await app.call(`${SHARED}/members`)).flush([
      ...MEMBERS,
      { userId: 'carla-id', displayName: 'Carla', role: 'MEMBER' },
    ]);

    await vi.waitFor(() => expect(rows()[0]).toContain('Carla paid you'));
  });

  it('address the user formally in Portuguese', async () => {
    await start();
    await app.chooseLanguage('pt');

    await vi.waitFor(() =>
      expect(labels('pl-share-row button')[0]).toContain('A sua parte de uma despesa da casa'),
    );
    expect(rows()[2]).toContain('Pagou a Bruno');
  });
});
