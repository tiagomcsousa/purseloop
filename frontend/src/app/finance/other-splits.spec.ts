import { AppHarness, ME, UNAVAILABLE } from '../../testing/app-harness';

const URL = '/api/spaces/household-id';
const HOUSEHOLD = {
  id: 'household-id',
  type: 'HOUSEHOLD',
  role: 'MEMBER',
  defaultCurrency: 'EUR',
  name: 'Home',
  displayName: 'Ana',
};
const ANA = { userId: 'user-id', displayName: 'Ana', role: 'MEMBER' };
const BRUNO = { userId: 'bruno-id', displayName: 'Bruno', role: 'OWNER' };
const CARLA = { userId: 'carla-id', displayName: 'Carla', role: 'MEMBER' };
const CATEGORIES = [
  {
    id: 'food',
    kind: 'EXPENSE',
    starterKey: 'GROCERIES',
    name: null,
    icon: 'DOTS',
    colour: 'GREY',
    archived: false,
  },
];
const usual = (method: string, percentages: Record<string, string | null>, wasReset = false) => ({
  method,
  shares: Object.entries(percentages).map(([memberId, percentage]) => ({ memberId, percentage })),
  wasReset,
});
const EQUAL = usual('EQUAL', { 'user-id': null, 'bruno-id': null });
const SIXTY_FORTY = usual('PERCENTAGE', { 'user-id': '60', 'bruno-id': '40' });
const RESET = usual('EQUAL', { 'user-id': null, 'bruno-id': null, 'carla-id': null }, true);
const expense = (split: object) => ({
  id: 'e1',
  kind: 'EXPENSE',
  amount: '10.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'food',
  counterparty: 'Mercado Azul',
  description: null,
  payerId: 'user-id',
  paidFromSharedAccount: false,
  addedBy: 'user-id',
  locked: false,
  split,
});
const BY_PERCENTAGES = expense({
  method: 'PERCENTAGE',
  shares: [
    { memberId: 'user-id', amount: '6.00', percentage: '60' },
    { memberId: 'bruno-id', amount: '4.00', percentage: '40' },
  ],
});
const BY_AMOUNTS = expense({
  method: 'EXACT',
  shares: [
    { memberId: 'user-id', amount: '7.50', percentage: null },
    { memberId: 'bruno-id', amount: '2.50', percentage: null },
  ],
});

describe('Other splits', () => {
  let app: AppHarness;

  const saveButton = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const request = (method: string, url: string) =>
    vi.waitFor(() => app.http.expectOne({ method, url }));
  const method = () =>
    app.text(app.sheet()!.querySelector('pl-split-editor .methods [aria-pressed="true"]')).trim();
  const typed = () =>
    Array.from(app.sheet()!.querySelectorAll<HTMLInputElement>('pl-split-editor input'), (field) =>
      [field.getAttribute('aria-label'), field.value].join(' '),
    );
  const message = () => app.text(app.sheet()!.querySelector('pl-split-editor .message')).trim();
  const saves = (can: boolean) => vi.waitFor(() => expect(saveButton().disabled).toBe(!can));
  const notice = () => app.text(app.page.querySelector('pl-usual-split-notice'));

  /** Reloads at once share an answer, so this answers whatever is waiting. */
  async function answer(path: string, body: object): Promise<void> {
    await vi.waitFor(() => {
      const calls = app.http
        .match({ method: 'GET', url: URL + path })
        .filter(({ cancelled }) => !cancelled);
      expect(calls).not.toEqual([]);
      calls.forEach((call) => call.flush(body));
    });
  }

  async function start(
    split: object = EQUAL,
    entries: object[] = [],
    members = [ANA, BRUNO],
  ): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    (await app.call('/api/me')).flush({ ...ME, spaces: [...ME.spaces, HOUSEHOLD] });
    await app.shows('Personal');
    app.click('Household');
    await answer('/members', members);
    await answer('/usual-split', split);
    await app.answerHousehold(entries, CATEGORIES);
    app.http.match(({ url }) => url.includes('/space-id/'));
    await app.shows(entries.length ? 'Mercado Azul' : 'Nothing here yet.');
  }

  async function openForm(split: object = EQUAL, members = [ANA, BRUNO]): Promise<void> {
    app.click('Expense');
    await app.sheetShows('Household expense');
    await answer('/members', members);
    await answer('/usual-split', split);
    await app.sheetShows('Equally');
    app.clickInSheet('Groceries');
  }

  async function openExpense(members = [ANA, BRUNO]): Promise<void> {
    app.page.querySelector<HTMLElement>('pl-entry-row button')!.click();
    await app.sheetShows('Household expense');
    await answer('/members', members);
    await app.sheetShows('Equally');
  }

  async function openSettings(): Promise<void> {
    app.click('Settings');
    await app.sheetShows('Usual split');
  }

  async function openUsualSplit(split: object = EQUAL, members = [ANA, BRUNO]): Promise<void> {
    await openSettings();
    Array.from(app.sheet()!.querySelectorAll<HTMLElement>('button.row'))
      .find((row) => app.text(row).includes('Usual split'))!
      .click();
    await vi.waitFor(() =>
      expect(app.sheet()!.querySelector('pl-usual-split-editor')).toBeTruthy(),
    );
    await answer('/members', members);
    await answer('/usual-split', split);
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

  it('by amounts fill in the other member and are saved', async () => {
    await start();
    await openForm();
    app.type('Amount', '10');
    app.clickInSheet('Amounts');
    await vi.waitFor(() => expect(typed()).toEqual(['Share of Ana 5.00', 'Share of Bruno 5.00']));

    app.type('Share of Ana', '2.5');

    await vi.waitFor(() => expect(typed()[1]).toBe('Share of Bruno 7.50'));
    expect(message()).toBe('');
    await saves(true);
    saveButton().click();
    expect((await request('POST', `${URL}/entries`)).request.body).toMatchObject({
      amount: '10',
      split: {
        method: 'EXACT',
        shares: [
          { memberId: 'user-id', amount: '2.5' },
          { memberId: 'bruno-id', amount: '7.50' },
        ],
      },
    });
  });

  it('by percentages show each share and are saved', async () => {
    await start();
    await openForm();
    app.type('Amount', '10.01');
    app.clickInSheet('Percentages');
    await vi.waitFor(() => expect(typed()).toEqual(['Share of Ana 50', 'Share of Bruno 50']));

    app.type('Share of Bruno', '40');

    await vi.waitFor(() => expect(typed()[0]).toBe('Share of Ana 60'));
    // The rest of a cent goes to Ana, who paid.
    expect(app.text(app.sheet()!.querySelector('pl-split-editor'))).toMatch(/€6\.01.*€4\.00/);
    saveButton().click();
    expect((await request('POST', `${URL}/entries`)).request.body).toMatchObject({
      split: {
        method: 'PERCENTAGE',
        shares: [
          { memberId: 'user-id', percentage: '60' },
          { memberId: 'bruno-id', percentage: '40' },
        ],
      },
    });
  });

  it('say what is missing or too much, and cannot be saved until they add up', async () => {
    const members = [ANA, BRUNO, CARLA];
    await start(EQUAL, [], members);
    await openForm(RESET, members);
    app.type('Amount', '10');
    app.clickInSheet('Amounts');
    await vi.waitFor(() => expect(typed()).toHaveLength(3));

    app.type('Share of Ana', '1');
    await vi.waitFor(() => expect(message()).toBe('€2.34 left to assign'));
    await saves(false);
    app.type('Share of Ana', '4');
    await vi.waitFor(() => expect(message()).toBe('€0.66 too much'));
    await saves(false);
    app.type('Share of Ana', 'x');
    await vi.waitFor(() => expect(message()).toBe('Type an amount, for example 12.50.'));
    await saves(false);
    app.type('Share of Ana', '3.34');
    await vi.waitFor(() => expect(message()).toBe(''));
    await saves(true);

    app.clickInSheet('Percentages');
    await vi.waitFor(() => expect(typed()[0]).toBe('Share of Ana 34'));
    app.type('Share of Ana', '33.5');
    await vi.waitFor(() => expect(message()).toBe('0.5% left to assign'));
    await saves(false);
    app.type('Share of Ana', '33.555');
    await vi.waitFor(() =>
      expect(message()).toBe('Type a percentage with up to two decimals, for example 33.33.'),
    );
    await saves(false);
  });

  it('fill in the other member again when the total is typed last', async () => {
    await start();
    await openForm();
    app.clickInSheet('Amounts');
    await vi.waitFor(() => expect(typed()).toHaveLength(2));
    app.type('Share of Ana', '6');

    app.type('Amount', '10');

    await vi.waitFor(() => expect(typed()[1]).toBe('Share of Bruno 4.00'));
    await saves(true);
  });

  it('say how much one member alone has too much', async () => {
    await start();
    await openForm();
    app.type('Amount', '10');
    app.clickInSheet('Amounts');
    await vi.waitFor(() => expect(typed()).toHaveLength(2));

    app.type('Share of Ana', '1');
    await vi.waitFor(() => expect(typed()[1]).toBe('Share of Bruno 9.00'));
    app.type('Share of Ana', '12');

    await vi.waitFor(() => expect(message()).toBe('€2.00 too much'));
    await saves(false);
  });

  it('keep the typed percentages while the user looks at the amounts', async () => {
    await start(SIXTY_FORTY);
    await openForm(SIXTY_FORTY);
    app.type('Amount', '10');
    app.type('Share of Ana', '70');
    await vi.waitFor(() => expect(typed()[1]).toBe('Share of Bruno 30'));

    app.clickInSheet('Amounts');
    await vi.waitFor(() => expect(typed()[0]).toBe('Share of Ana 7.00'));
    app.clickInSheet('Percentages');

    await vi.waitFor(() => expect(typed()).toEqual(['Share of Ana 70', 'Share of Bruno 30']));
  });

  it('open again as 60/40, also after the amount is changed', async () => {
    await start(EQUAL, [BY_PERCENTAGES]);
    await openExpense();
    expect(method()).toBe('Percentages');
    expect(typed()).toEqual(['Share of Ana 60', 'Share of Bruno 40']);

    app.type('Amount', '20');

    await vi.waitFor(() =>
      expect(app.text(app.sheet()!.querySelector('pl-split-editor'))).toMatch(/€12\.00.*€8\.00/),
    );
    expect(typed()).toEqual(['Share of Ana 60', 'Share of Bruno 40']);
    saveButton().click();
    expect((await request('PUT', `${URL}/entries/e1`)).request.body).toMatchObject({
      amount: '20',
      split: { method: 'PERCENTAGE' },
    });
  });

  it('by amounts need a new split when the amount changes', async () => {
    await start(EQUAL, [BY_AMOUNTS]);
    await openExpense();
    expect(typed()).toEqual(['Share of Ana 7.50', 'Share of Bruno 2.50']);
    await saves(true);

    app.type('Amount', '12');

    await vi.waitFor(() => expect(message()).toBe('€2.00 left to assign'));
    await saves(false);
  });

  it('are typed and shown in Portuguese too', async () => {
    await start(EQUAL, [BY_AMOUNTS]);
    await app.chooseLanguage('pt');
    app.page.querySelector<HTMLElement>('pl-entry-row button')!.click();
    await app.sheetShows('Despesa da casa');
    await answer('/members', [ANA, BRUNO]);
    await app.sheetShows('Percentagens');
    expect(typed()).toEqual(['Parte de Ana 7,50', 'Parte de Bruno 2,50']);

    app.type('Parte de Ana', '6,5');

    await vi.waitFor(() => expect(typed()[1]).toBe('Parte de Bruno 3,50'));
  });

  it('start with the usual split in a new expense, and only there', async () => {
    await start(SIXTY_FORTY, [
      expense({
        method: 'EQUAL',
        shares: [{ memberId: 'user-id', amount: '10.00', percentage: null }],
      }),
    ]);
    await openExpense();
    expect(method()).toBe('Equally');
    app.clickInSheet('Close');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());

    await openForm(SIXTY_FORTY);

    expect(method()).toBe('Percentages');
    expect(typed()).toEqual(['Share of Ana 60', 'Share of Bruno 40']);
  });

  it('wait for the usual split before a new expense can be saved', async () => {
    await start();
    app.click('Expense');
    await app.sheetShows('Household expense');
    app.type('Amount', '10');
    app.clickInSheet('Groceries');
    await answer('/members', [ANA, BRUNO]);
    (await app.call(`${URL}/usual-split`)).flush(null, UNAVAILABLE);

    await app.sheetShows('We could not load the usual split.');
    await saves(false);
    app.clickInSheet('Try again');
    await answer('/usual-split', EQUAL);
    await saves(true);
  });

  it('have a usual one that any member can set', async () => {
    await start();
    await openUsualSplit();
    expect(app.text(app.sheet())).not.toContain('Amounts');
    app.clickInSheet('Percentages');
    await vi.waitFor(() => expect(typed()).toHaveLength(2));
    app.type('Share of Ana', '60');
    await vi.waitFor(() => expect(typed()[1]).toBe('Share of Bruno 40'));
    saveButton().click();

    const save = await request('PUT', `${URL}/usual-split`);
    expect(save.request.body).toEqual({
      method: 'PERCENTAGE',
      shares: [
        { memberId: 'user-id', percentage: '60' },
        { memberId: 'bruno-id', percentage: '40' },
      ],
      householdMemberIds: ['user-id', 'bruno-id'],
    });
    save.flush(SIXTY_FORTY);

    await app.sheetShows('Ana 60% · Bruno 40%');
  });

  it('keep the usual one as typed when saving fails', async () => {
    await start(SIXTY_FORTY);
    await openUsualSplit(SIXTY_FORTY);
    app.type('Share of Ana', '70');
    await vi.waitFor(() => expect(typed()[1]).toBe('Share of Bruno 30'));
    saveButton().click();
    (await request('PUT', `${URL}/usual-split`)).flush(null, UNAVAILABLE);

    await app.sheetShows('We could not save it.');
    expect(typed()).toEqual(['Share of Ana 70', 'Share of Bruno 30']);
    await saves(true);
  });

  it('say when the members changed while the usual one was set', async () => {
    await start(SIXTY_FORTY);
    await openUsualSplit(SIXTY_FORTY);
    saveButton().click();
    (await request('PUT', `${URL}/usual-split`)).flush(RESET);

    await app.sheetShows('Someone has just joined or left. Check the split and save it again.');
    await answer('/members', [ANA, BRUNO, CARLA]);
    await vi.waitFor(() =>
      expect(typed()).toEqual(['Share of Ana 60', 'Share of Bruno 40', 'Share of Carla ']),
    );
    saveButton().click();
    expect((await request('PUT', `${URL}/usual-split`)).request.body).toMatchObject({
      householdMemberIds: ['user-id', 'bruno-id', 'carla-id'],
    });
  });

  it('can set the usual one again after someone in it has left', async () => {
    await start(EQUAL, [], [ANA, BRUNO, CARLA]);
    await openUsualSplit(EQUAL, [ANA, BRUNO, CARLA]);
    saveButton().click();
    (await request('PUT', `${URL}/usual-split`)).flush(
      { code: 'finance.entry.split_not_member' },
      { status: 400, statusText: 'Bad Request' },
    );

    await app.sheetShows('Someone has just joined or left. Check the split and save it again.');
    await answer('/members', [ANA, BRUNO]);
    await vi.waitFor(() => expect(app.text(app.sheet())).not.toContain('Carla'));
    await saves(true);
    saveButton().click();
    expect((await request('PUT', `${URL}/usual-split`)).request.body).toEqual({
      method: 'EQUAL',
      memberIds: ['user-id', 'bruno-id'],
      householdMemberIds: ['user-id', 'bruno-id'],
    });
  });

  it('tell the members when the usual one went back to equal, until someone keeps it', async () => {
    await start(RESET, [], [ANA, BRUNO, CARLA]);
    await vi.waitFor(() => expect(notice()).toContain('Your usual split is equal again'));

    app.click('Keep equal');
    await answer('/usual-split', RESET);

    const save = await request('PUT', `${URL}/usual-split`);
    expect(save.request.body).toEqual({
      method: 'EQUAL',
      memberIds: ['user-id', 'bruno-id', 'carla-id'],
      householdMemberIds: ['user-id', 'bruno-id', 'carla-id'],
    });
    save.flush({ ...RESET, wasReset: false });
    await vi.waitFor(() => expect(notice()).toBe(''));
  });

  it('do not lose a usual one that someone else has just set', async () => {
    await start(RESET, [], [ANA, BRUNO, CARLA]);
    await vi.waitFor(() => expect(notice()).toContain('Your usual split is equal again'));

    app.click('Keep equal');
    await answer('/usual-split', SIXTY_FORTY);

    await vi.waitFor(() => expect(notice()).toBe(''));
    app.http.expectNone({ method: 'PUT', url: `${URL}/usual-split` });
  });

  it('can be set from the notice', async () => {
    const members = [ANA, BRUNO, CARLA];
    await start(RESET, [], members);
    await vi.waitFor(() => expect(notice()).toContain('Your usual split is equal again'));

    app.click('Set the usual split');
    await vi.waitFor(() =>
      expect(app.sheet()?.querySelector('pl-usual-split-editor')).toBeTruthy(),
    );
    await answer('/members', members);
    await answer('/usual-split', RESET);
    await app.sheetShows('Equally');
    saveButton().click();
    (await request('PUT', `${URL}/usual-split`)).flush({ ...RESET, wasReset: false });

    await vi.waitFor(() => expect(app.sheet()).toBeNull());
    expect(notice()).toBe('');
  });

  it('do not mention a usual one that was not reset', async () => {
    await start(SIXTY_FORTY);

    expect(notice()).toBe('');
  });
});
