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
const category = (
  id: string,
  starterKey: string | null,
  name: string | null = null,
  kind = 'EXPENSE',
) => ({ id, kind, starterKey, name, icon: 'DOTS', colour: 'GREY', archived: false });
const CATEGORIES = [
  category('food', 'GROCERIES', 'My groceries'),
  category('dog', null, 'pets'),
  category('gym', null, 'Gym'),
  category('salary', 'SALARY', null, 'INCOME'),
];
const HOUSEHOLD_CATEGORIES = [
  category('shared-food', 'GROCERIES', 'Food at home'),
  category('shared-bills', 'BILLS'),
  category('shared-pets', null, 'Pets'),
];
const USUAL_SPLIT = {
  method: 'PERCENTAGE',
  shares: [
    { memberId: 'user-id', percentage: '60' },
    { memberId: 'bruno-id', percentage: '40' },
  ],
  wasReset: false,
};
const PERSONAL = '/api/spaces/space-id';
const SHARED = '/api/spaces/household-id';
const ENTRY = {
  id: 'e1',
  kind: 'EXPENSE',
  amount: '20.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'food',
  counterparty: 'Mercado Azul',
  description: 'Dinner',
  payerId: null,
  paidFromSharedAccount: false,
  addedBy: null,
  locked: false,
  split: null,
};
const SHARED_ENTRY = {
  ...ENTRY,
  id: 'h1',
  categoryId: 'shared-food',
  payerId: 'user-id',
  addedBy: 'user-id',
  split: {
    method: 'PERCENTAGE',
    shares: [
      { memberId: 'user-id', amount: '12.00', percentage: '60' },
      { memberId: 'bruno-id', amount: '8.00', percentage: '40' },
    ],
  },
};
const SHARE = {
  entryId: 'h1',
  spaceId: 'household-id',
  amount: '12.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'food',
  householdCategory: null,
  counterparty: 'Mercado Azul',
  description: 'Dinner',
};
const page = (changes: object = {}) => ({
  entries: [],
  transfers: [],
  shares: [],
  nextCursor: null,
  ...changes,
});
const spent = (amount: string) => ({
  totals: [{ currency: 'EUR', spent: amount, earned: '0.00' }],
  categories: [
    { kind: 'EXPENSE', categoryId: 'food', currency: 'EUR', amount, householdCategory: null },
  ],
});
const WARNING = 'The other members will see the full amount, the place and the note.';

describe('Sharing an expense with the household', () => {
  let app: AppHarness;

  const sharing = () => app.sheet()!.querySelector<HTMLButtonElement>('button[role="switch"]');
  const saveButton = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const pressed = (within: string) =>
    Array.from(
      app.sheet()!.querySelectorAll<HTMLElement>(`${within} button[aria-pressed="true"]`),
      (button) => app.text(button).trim(),
    );
  const choose = (within: string, name: string) =>
    Array.from(app.sheet()!.querySelectorAll<HTMLElement>(`${within} button`))
      .find((button) => app.text(button).includes(name))!
      .click();
  const pick = (name: string) => choose('pl-category-picker', name);
  const request = (method: string, url: string) =>
    vi.waitFor(() => app.http.expectOne({ method, url }));

  /** Every open call for it: some are sent when the app starts, and again when the form needs the latest. */
  const answer = (path: string, body: object) =>
    vi.waitFor(() => {
      const calls = app.http.match(`${SHARED}${path}`).filter(({ cancelled }) => !cancelled);
      expect(calls).not.toEqual([]);
      calls.forEach((call) => call.flush(body));
    });

  async function start({ isMember = true, entries = [ENTRY] as object[] } = {}): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    const spaces = isMember ? [...ME.spaces, HOUSEHOLD] : ME.spaces;
    (await app.call('/api/me')).flush({ ...ME, spaces });
    (await app.call(`${PERSONAL}/categories`)).flush(CATEGORIES);
    (await app.call(`${PERSONAL}/entries?period=2026-12`)).flush(page({ entries }));
    (await app.call(`${PERSONAL}/summary?period=2026-12`)).flush(spent('20.00'));
    await app.shows('Spent €20.00');
  }

  async function openForm(): Promise<void> {
    app.click('Expense');
    await app.sheetShows('My groceries');
  }

  async function openEntry(): Promise<void> {
    await vi.waitFor(() => expect(app.page.querySelector('pl-entry-row button')).not.toBeNull());
    app.page.querySelector<HTMLElement>('pl-entry-row button')!.click();
    await app.sheetShows('My groceries');
  }

  async function turnOn(
    split: object = USUAL_SPLIT,
    categories: object[] = HOUSEHOLD_CATEGORIES,
    known: object[] = [],
  ): Promise<void> {
    sharing()!.click();
    await answer('/categories', categories);
    await answer('/counterparties', known);
    await answer('/members', MEMBERS);
    await answer('/usual-split', split);
    await answer('/shared-account', { enabled: false });
    await app.sheetShows('Paid by');
    await app.sheetShows('Percentages');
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

  it('is only offered to users in a household', async () => {
    await start({ isMember: false });
    await openForm();

    expect(sharing()).toBeNull();
  });

  it('is offered for expenses, but not for incomes', async () => {
    await start();
    await openForm();
    expect(app.text(sharing()!)).toContain('Share with household');
    expect(sharing()!.getAttribute('aria-checked')).toBe('false');
    expect(app.text(app.sheet())).not.toContain('Paid by');
    await turnOn();

    app.clickInSheet('Income');

    await vi.waitFor(() => expect(sharing()).toBeNull());
    expect(app.text(app.sheet())).not.toContain('Paid by');
    pick('Salary');
    app.type('Amount', '5');
    await save();
    const add = await request('POST', `${PERSONAL}/entries`);
    expect(add.request.body.split).toBeUndefined();
  });

  it('adds a new expense to the household, with the usual split', async () => {
    await start();
    await openForm();
    app.type('Amount', '20');
    pick('My groceries');
    await turnOn();

    expect(pressed('pl-member-picker')[0]).toContain('Ana');
    expect(app.field('Share of Ana').value).toBe('60');
    expect(app.field('Share of Bruno').value).toBe('40');
    await app.sheetShows(WARNING);
    expect(app.text(app.sheet())).not.toContain('cannot come back');
    expect(app.text(saveButton())).toContain('Share €20.00');
    await save();

    const add = await request('POST', `${SHARED}/entries`);
    expect(add.request.body).toEqual({
      saveId: expect.any(String),
      kind: 'EXPENSE',
      amount: '20',
      currency: 'EUR',
      date: '2026-12-20',
      categoryId: 'shared-food',
      counterparty: null,
      description: null,
      payerId: 'user-id',
      paidFromSharedAccount: false,
      split: {
        method: 'PERCENTAGE',
        shares: [
          { memberId: 'user-id', percentage: '60' },
          { memberId: 'bruno-id', percentage: '40' },
        ],
      },
    });
    add.flush(SHARED_ENTRY);
    await app.toasts('Expense shared with the household');
  });

  it('moves a recorded expense, and only the share stays', async () => {
    await start();
    await openEntry();
    await turnOn();
    await app.sheetShows(`It moves to the household and cannot come back. ${WARNING}`);
    expect(pressed('pl-category-picker')).toEqual(['Food at home']);
    await save();

    const move = await request('POST', `${SHARED}/entries`);
    expect(move.request.body).toMatchObject({
      personalEntryId: 'e1',
      amount: '20.00',
      categoryId: 'shared-food',
      counterparty: 'Mercado Azul',
      description: 'Dinner',
      date: '2026-12-19',
    });
    move.flush(SHARED_ENTRY);
    await app.toasts('Expense shared with the household');
    (await app.call(`${PERSONAL}/entries?period=2026-12`)).flush(page({ shares: [SHARE] }));
    (await app.call(`${PERSONAL}/summary?period=2026-12`)).flush(spent('12.00'));
    await app.shows('Spent €12.00');
    await vi.waitFor(() => expect(app.page.querySelector('pl-share-row')).not.toBeNull());
    expect(app.page.querySelector('pl-entry-row')).toBeNull();
  });

  it('sends the same save ID when it tries to move an expense again', async () => {
    await start();
    await openEntry();
    await turnOn();
    await save();
    const first = await request('POST', `${SHARED}/entries`);
    first.flush(null, UNAVAILABLE);
    await app.sheetShows('We could not save it.');
    expect(sharing()!.getAttribute('aria-checked')).toBe('true');

    await save();

    const second = await request('POST', `${SHARED}/entries`);
    expect(second.request.body).toEqual(first.request.body);
  });

  it('keeps a new expense where it was sent when the answer is lost', async () => {
    await start();
    await openForm();
    app.type('Amount', '20');
    pick('My groceries');
    await save();
    (await request('POST', `${PERSONAL}/entries`)).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not save it.');

    expect(sharing()!.getAttribute('aria-disabled')).toBe('true');
    sharing()!.click();
    await save();

    await request('POST', `${PERSONAL}/entries`);
  });

  it('does not turn a shared expense into an income when the answer is lost', async () => {
    await start();
    await openForm();
    app.type('Amount', '20');
    pick('My groceries');
    await turnOn();
    await save();
    (await request('POST', `${SHARED}/entries`)).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not save it.');

    app.clickInSheet('Income');
    sharing()!.click();
    await save();

    await request('POST', `${SHARED}/entries`);
  });

  it('can be turned off again after the household refused it', async () => {
    await start();
    await openForm();
    app.type('Amount', '20');
    pick('My groceries');
    await turnOn();
    await save();
    (await request('POST', `${SHARED}/entries`)).flush(
      { code: 'finance.entry.split_not_member' },
      { status: 400, statusText: 'Bad Request' },
    );
    await app.sheetShows('Someone in the split is no longer in the household.');

    sharing()!.click();

    await vi.waitFor(() => expect(app.text(app.sheet())).not.toContain('Paid by'));
    expect(pressed('pl-category-picker')).toEqual(['My groceries']);
    await save();
    const add = await request('POST', `${PERSONAL}/entries`);
    expect(add.request.body.categoryId).toBe('food');
    expect(add.request.body.payerId).toBeUndefined();
  });

  it('lets the user choose another payer, split and household category', async () => {
    await start();
    await openEntry();
    await turnOn({ ...USUAL_SPLIT, method: 'EQUAL' });
    choose('pl-member-picker', 'Bruno');
    pick('Bills');
    await save();

    const move = await request('POST', `${SHARED}/entries`);
    expect(move.request.body).toMatchObject({
      categoryId: 'shared-bills',
      payerId: 'bruno-id',
      split: { method: 'EQUAL', memberIds: ['user-id', 'bruno-id'] },
    });
  });

  it('finds a household category with the same name', async () => {
    await start({ entries: [{ ...ENTRY, categoryId: 'dog' }] });
    await openEntry();
    await turnOn();

    expect(pressed('pl-category-picker')).toEqual(['Pets']);
  });

  it('suggests what the household used before when no category matches', async () => {
    await start({ entries: [{ ...ENTRY, categoryId: 'gym' }] });
    await openEntry();
    await turnOn(USUAL_SPLIT, HOUSEHOLD_CATEGORIES, [
      { kind: 'EXPENSE', name: 'Mercado Azul', categoryId: 'shared-pets' },
    ]);

    await vi.waitFor(() => expect(pressed('pl-category-picker')).toEqual(['Pets Suggested']));
  });

  it('waits for a category when the household has none that matches', async () => {
    await start({ entries: [{ ...ENTRY, categoryId: 'gym', counterparty: null }] });
    await openEntry();
    await turnOn();

    expect(pressed('pl-category-picker')).toEqual([]);
    expect(saveButton().disabled).toBe(true);
    pick('Bills');
    await save();
    const move = await request('POST', `${SHARED}/entries`);
    expect(move.request.body.categoryId).toBe('shared-bills');
  });

  it('is not offered inside the household', async () => {
    await start({ entries: [] });
    app.click('Household');
    await app.answerHousehold([], HOUSEHOLD_CATEGORIES);
    app.click('Expense');
    await app.sheetShows('Household expense');

    expect(sharing()).toBeNull();
  });

  it('is explained in Portuguese', async () => {
    await start();
    await app.chooseLanguage('pt');
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('pt-PT'));
    await openEntry();

    expect(app.text(sharing()!)).toContain('Partilhar com a casa');
    sharing()!.click();
    await app.sheetShows('Os outros membros vão ver o valor total, o local e a nota.');
  });
});
