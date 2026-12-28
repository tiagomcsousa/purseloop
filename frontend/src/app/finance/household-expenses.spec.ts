import { AppHarness, ME, UNAVAILABLE } from '../../testing/app-harness';

const HOUSEHOLD = {
  id: 'household-id',
  type: 'HOUSEHOLD',
  role: 'OWNER',
  defaultCurrency: 'GBP',
  name: 'Home',
  displayName: 'Ana',
};
const ANA = { userId: 'user-id', displayName: 'Ana', role: 'OWNER' };
const BRUNO = { userId: 'bruno-id', displayName: 'Bruno', role: 'MEMBER' };
const CARLA = { userId: 'carla-id', displayName: 'Carla', role: 'MEMBER' };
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
const URL = '/api/spaces/household-id';
const share = (memberId: string, amount: string) => ({ memberId, amount, percentage: null });
const DINNER = {
  id: 'e1',
  kind: 'EXPENSE',
  amount: '10.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'food',
  counterparty: 'Mercado Azul',
  description: null,
  payerId: 'bruno-id',
  paidFromSharedAccount: false,
  addedBy: 'carla-id',
  locked: false,
  split: { method: 'EQUAL', shares: [share('bruno-id', '5.00'), share('user-id', '5.00')] },
};

describe('Household expenses', () => {
  let app: AppHarness;

  const saveButton = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const people = () =>
    Array.from(app.sheet()!.querySelectorAll<HTMLElement>('[role="checkbox"]'), (row) => ({
      name: row.querySelector('span')!.textContent,
      isIn: row.getAttribute('aria-checked') === 'true',
      share: row.querySelector('b')!.textContent,
    }));
  const person = (name: string) =>
    Array.from(app.sheet()!.querySelectorAll<HTMLElement>('[role="checkbox"]')).find((row) =>
      app.text(row).includes(name),
    )!;
  const payerButton = (name: string) =>
    Array.from(app.sheet()!.querySelectorAll<HTMLElement>('.people button')).find((button) =>
      app.text(button).includes(name),
    )!;
  const payer = () =>
    app.text(app.sheet()!.querySelector('.people [aria-pressed="true"] span')).trim();
  const request = (method: string, url: string) =>
    vi.waitFor(() => app.http.expectOne({ method, url }));

  /** Reloads at once share an answer, so this answers whatever is waiting. */
  async function answerMembers(members: object[]): Promise<void> {
    await vi.waitFor(() => {
      const calls = app.http.match(`${URL}/members`).filter(({ cancelled }) => !cancelled);
      expect(calls).not.toEqual([]);
      calls.forEach((call) => call.flush(members));
    });
  }

  async function answerUsualSplit(members: { userId: string }[]): Promise<void> {
    const shares = members.map(({ userId }) => ({ memberId: userId, percentage: null }));
    await vi.waitFor(() => {
      const calls = app.http.match(`${URL}/usual-split`).filter(({ cancelled }) => !cancelled);
      expect(calls).not.toEqual([]);
      calls.forEach((call) => call.flush({ method: 'EQUAL', shares, wasReset: false }));
    });
  }

  async function start(entries: object[] = [], members = [ANA, BRUNO, CARLA]): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    (await app.call('/api/me')).flush({ ...ME, spaces: [...ME.spaces, HOUSEHOLD] });
    await app.shows('Personal');
    app.click('Household');
    await answerMembers(members);
    await app.answerHousehold(entries, CATEGORIES);
    // What the personal side asked for was cancelled by the switch.
    app.http.match(({ url }) => url.includes('/space-id/'));
    await app.shows(entries.length ? 'Mercado Azul' : 'Nothing here yet.');
    await vi.waitFor(() => {
      app.http.match(`${URL}/members`).forEach((call) => call.flush(members));
      expect(app.text(app.page.querySelector('pl-household-members'))).toContain(
        members[members.length - 1].displayName,
      );
    });
  }

  async function openForm(members = [ANA, BRUNO, CARLA]): Promise<void> {
    app.click('Expense');
    await app.sheetShows('Household expense');
    await answerMembers(members);
    await answerUsualSplit(members);
    await app.sheetShows('Equally');
  }

  async function openDinner(members = [ANA, BRUNO, CARLA]): Promise<void> {
    app.page.querySelector<HTMLElement>('pl-entry-row button')!.click();
    await app.sheetShows('Household expense');
    await answerMembers(members);
    await app.sheetShows('Equally');
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
  });
  afterEach(() => {
    app.cleanUp();
    vi.useRealTimers();
  });

  it('are listed with who paid and the share of the user', async () => {
    const withoutMe = {
      ...DINNER,
      id: 'e0',
      split: { method: 'EQUAL', shares: [share('carla-id', '10.00')] },
    };
    await start([DINNER, withoutMe]);

    const rows = Array.from(app.page.querySelectorAll<HTMLElement>('pl-entry-row'), (row) =>
      app.text(row),
    );
    expect(rows[0]).toContain('Paid by Bruno · your share €5.00');
    expect(rows[0]).toContain('−€10.00');
    expect(rows[1]).toContain('Paid by Bruno · you have no share');
    expect(app.page.querySelector('pl-entry-row button')!.getAttribute('aria-label')).toContain(
      'Mercado Azul, Groceries, Paid by Bruno',
    );
  });

  it.each(['{{x}}', '{{name}}', '{{ name }} & co'])(
    'show a member called %s as they typed it',
    async (displayName) => {
      await start([DINNER], [ANA, CARLA, { ...BRUNO, displayName }]);

      expect(app.text(app.page.querySelector('pl-entry-row'))).toContain(
        `Paid by ${displayName} · your share €5.00`,
      );
    },
  );

  it('start with the user as the payer, everyone in the split and the default currency', async () => {
    await start();
    await openForm();
    app.type('Amount', '10');
    app.clickInSheet('Groceries');

    await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
    expect(payer()).toBe('Ana');
    expect(people()).toEqual([
      { name: 'Ana', isIn: true, share: '£3.34' },
      { name: 'Bruno', isIn: true, share: '£3.33' },
      { name: 'Carla', isIn: true, share: '£3.33' },
    ]);
    expect(app.sheet()!.querySelector('.kinds')).toBeNull();
    saveButton().click();

    const save = await request('POST', `${URL}/entries`);
    expect(save.request.body).toMatchObject({
      kind: 'EXPENSE',
      amount: '10',
      currency: 'GBP',
      payerId: 'user-id',
      split: { method: 'EQUAL', memberIds: ['user-id', 'bruno-id', 'carla-id'] },
    });
    save.flush(DINNER);
    await app.toasts('Expense added');
    (await app.call(`${URL}/entries?period=2026-12`)).flush({
      entries: [DINNER],
      transfers: [],
      shares: [],
      nextCursor: null,
    });
    await app.shows('Mercado Azul');
  });

  it('can be paid by someone else and leave someone out', async () => {
    await start();
    await openForm();
    app.type('Amount', '0.05');
    app.clickInSheet('Groceries');
    payerButton('Bruno').click();
    person('Bruno').click();

    await vi.waitFor(() =>
      expect(people().map(({ share }) => share)).toEqual(['£0.03', '£0.00', '£0.02']),
    );
    saveButton().click();

    expect((await request('POST', `${URL}/entries`)).request.body).toMatchObject({
      payerId: 'bruno-id',
      split: { memberIds: ['user-id', 'carla-id'] },
    });
  });

  it('need someone in the split', async () => {
    await start([], [ANA]);
    await openForm([ANA]);
    app.type('Amount', '10');
    app.clickInSheet('Groceries');
    await vi.waitFor(() => expect(saveButton().disabled).toBe(false));

    person('Ana').click();

    await app.sheetShows('Choose at least one person.');
    expect(saveButton().disabled).toBe(true);
  });

  it('open with their payer, their split and who added them, and can be changed', async () => {
    await start([DINNER]);
    await openDinner();

    expect(payer()).toBe('Bruno');
    expect(people().map(({ isIn }) => isIn)).toEqual([true, true, false]);
    await app.sheetShows('Added by Carla');

    app.type('Amount', '12');
    person('Carla').click();
    await vi.waitFor(() =>
      expect(people()[2]).toEqual({ name: 'Carla', isIn: true, share: '€4.00' }),
    );
    saveButton().click();

    const save = await request('PUT', `${URL}/entries/e1`);
    expect(save.request.body).toMatchObject({
      amount: '12',
      payerId: 'bruno-id',
      split: { memberIds: ['user-id', 'bruno-id', 'carla-id'] },
    });
  });

  it('can be deleted by any member', async () => {
    await start([DINNER]);
    await openDinner();
    app.clickInSheet('Delete');
    await app.sheetShows('Delete this entry?');
    app.clickInSheet('Yes, delete');

    (await request('DELETE', `${URL}/entries/e1`)).flush(null, {
      status: 204,
      statusText: 'No Content',
    });
    (await app.call(`${URL}/entries?period=2026-12`)).flush({
      entries: [],
      transfers: [],
      shares: [],
      nextCursor: null,
    });
    await app.shows('Nothing here yet.');
  });

  it('keep what was typed when saving fails, and are sent again with the same save ID', async () => {
    await start();
    await openForm();
    app.type('Amount', '10');
    app.clickInSheet('Groceries');
    person('Carla').click();
    await vi.waitFor(() => expect(people()[2].isIn).toBe(false));
    saveButton().click();
    const first = await request('POST', `${URL}/entries`);
    first.flush(null, UNAVAILABLE);
    await app.sheetShows('We could not save it.');

    expect(app.field('Amount').value).toBe('10');
    expect(people()[2].isIn).toBe(false);
    saveButton().click();

    expect((await request('POST', `${URL}/entries`)).request.body).toEqual(first.request.body);
  });

  it('cannot be saved while the members are not known', async () => {
    await start();
    app.click('Expense');
    await app.sheetShows('Household expense');
    app.type('Amount', '10');
    app.clickInSheet('Groceries');
    (await app.call(`${URL}/members`)).flush(null, UNAVAILABLE);

    await app.sheetShows('We could not load the members.');
    expect(saveButton().disabled).toBe(true);
    app.clickInSheet('Try again');
    await answerMembers([ANA, BRUNO, CARLA]);
    await answerUsualSplit([ANA, BRUNO, CARLA]);
    await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
  });

  it('get a category from what the household used before', async () => {
    await start();
    await openForm();
    (await app.call(`${URL}/counterparties`)).flush([
      { kind: 'EXPENSE', name: 'Azul', categoryId: 'bills' },
    ]);

    app.type('Where', 'azul');

    await app.sheetShows('Suggested category: Bills');
  });

  it('have their own categories, without incomes', async () => {
    await start();

    app.click('Categories');

    await app.sheetShows('Groceries');
    expect(app.text(app.sheet())).not.toContain('Incomes');
  });

  it('do not get a personal category that is saved after the switch', async () => {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    (await app.call('/api/me')).flush({ ...ME, spaces: [...ME.spaces, HOUSEHOLD] });
    (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
    app.click('Categories');
    await app.sheetShows('Groceries');
    app.clickInSheet('New expense category');
    await vi.waitFor(() => expect(app.field('Name')).not.toBeNull());
    app.type('Name', 'Pets');
    await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
    saveButton().click();
    const save = await request('POST', '/api/spaces/space-id/categories');
    app.clickInSheet('Close');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());
    app.click('Household');
    await app.answerHousehold([], CATEGORIES);

    save.flush({ ...category('pets', 'OTHER'), starterKey: null, name: 'Pets' });

    app.click('Categories');
    await app.sheetShows('Groceries');
    expect(app.text(app.sheet())).not.toContain('Pets');
  });

  it('are loaded again when the user comes back to the app', async () => {
    await start();

    document.dispatchEvent(new Event('visibilitychange'));

    await app.answerHousehold([DINNER], CATEGORIES);
    await app.shows('Mercado Azul');
  });

  it('make way for the personal entries and back', async () => {
    await start([DINNER]);

    app.click('Personal');

    (await app.call('/api/spaces/space-id/entries?period=2026-12')).flush({
      entries: [
        {
          ...DINNER,
          counterparty: 'Cinema',
          payerId: null,
          paidFromSharedAccount: false,
          addedBy: null,
          locked: false,
          split: null,
        },
      ],
      transfers: [],
      shares: [],
      nextCursor: null,
    });
    (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
    await app.shows('Cinema');
    expect(app.text()).not.toContain('Mercado Azul');
    expect(app.text()).not.toContain('Paid by');

    app.click('Household');
    await app.answerHousehold([DINNER], CATEGORIES);
    await app.shows('Mercado Azul');
    expect(app.text()).not.toContain('Cinema');
  });

  it('are shown in Portuguese too', async () => {
    await start([DINNER]);
    await app.chooseLanguage('pt');

    await app.shows('Pago por Bruno · a sua parte 5,00');
    app.click('Despesa');
    await app.sheetShows('Despesa da casa');
  });
});
