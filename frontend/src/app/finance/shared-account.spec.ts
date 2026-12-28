import { AppHarness, ME, UNAVAILABLE } from '../../testing/app-harness';

const HOUSEHOLD = {
  id: 'household-id',
  type: 'HOUSEHOLD',
  role: 'OWNER',
  defaultCurrency: 'EUR',
  name: 'Home',
  displayName: 'Ana',
};
const ANA = { userId: 'user-id', displayName: 'Ana', role: 'OWNER' };
const BRUNO = { userId: 'bruno-id', displayName: 'Bruno', role: 'MEMBER' };
const BRUNO_OWNS = [
  { ...ANA, role: 'MEMBER' },
  { ...BRUNO, role: 'OWNER' },
];
const CATEGORIES = [
  {
    id: 'home',
    kind: 'EXPENSE',
    starterKey: 'HOUSING',
    name: null,
    icon: 'DOTS',
    colour: 'GREY',
    archived: false,
  },
];
const URL = '/api/spaces/household-id';
const RENT = {
  id: 'e1',
  kind: 'EXPENSE',
  amount: '800.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'home',
  counterparty: 'Landlord',
  description: null,
  payerId: null,
  paidFromSharedAccount: true,
  addedBy: 'bruno-id',
  locked: false,
  split: {
    method: 'EQUAL',
    shares: [
      { memberId: 'user-id', amount: '400.00', percentage: null },
      { memberId: 'bruno-id', amount: '400.00', percentage: null },
    ],
  },
};
const sides = (fromId: string | null, toId: string | null) => ({
  fromId,
  fromSharedAccount: fromId === null,
  toId,
  toSharedAccount: toId === null,
});
const transfer = (id: string, fromId: string | null, toId: string | null) => ({
  id,
  ...sides(fromId, toId),
  amount: '100.00',
  currency: 'EUR',
  date: '2026-12-19',
  addedBy: 'bruno-id',
  locked: false,
});
const suggestion = (fromId: string | null, toId: string | null, amount: string) => ({
  ...sides(fromId, toId),
  amount,
});
const toSettle = (ana: string, bruno: string, ...suggestedTransfers: object[]) => ({
  currency: 'EUR',
  positions: [
    { memberId: 'user-id', amount: ana },
    { memberId: 'bruno-id', amount: bruno },
  ],
  suggestedTransfers,
});
const BOTH_OWE_THE_RENT = toSettle(
  '-400.00',
  '-400.00',
  suggestion('user-id', null, '400.00'),
  suggestion('bruno-id', null, '400.00'),
);

interface Options {
  role?: 'OWNER' | 'MEMBER';
  positions?: object[];
  entries?: object[];
  transfers?: object[];
  people?: object[];
}

describe('Shared account', () => {
  let app: AppHarness;

  const header = () =>
    Array.from(app.page.querySelectorAll<HTMLElement>('pl-to-settle section > *'), (part) =>
      app.text(part).trim(),
    )
      .join(' ')
      .trim();
  const rows = () =>
    Array.from(app.page.querySelectorAll<HTMLElement>('pl-entry-list li'), (row) =>
      app.text(row).trim(),
    );
  const saveButton = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const after = () => app.text(app.sheet()!.querySelector('.after')).trim();
  const picker = (label: string) =>
    app.sheet()!.querySelector<HTMLElement>(`[role="group"][aria-label="${label}"]`)!;
  const offered = (label: string) =>
    Array.from(picker(label).querySelectorAll('button span'), (name) => name.textContent!.trim());
  const chosen = (label: string) =>
    app.text(picker(label).querySelector('[aria-pressed="true"] span')).trim();
  const choose = (label: string, name: string) =>
    Array.from(picker(label).querySelectorAll('button'))
      .find((button) => app.text(button).includes(name))!
      .click();
  const arrow = () => app.sheet()!.querySelector('.way ion-icon')!.getAttribute('aria-label');
  const setting = () => app.sheet()!.querySelector<HTMLButtonElement>('[role="switch"]');
  const request = (method: string, url: string) =>
    vi.waitFor(() => app.http.expectOne({ method, url }));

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
    enabled: boolean,
    { role = 'OWNER', people = [ANA, BRUNO], ...data }: Options = {},
  ): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    (await app.call('/api/me')).flush({
      ...ME,
      spaces: [...ME.spaces, { ...HOUSEHOLD, role }],
    });
    await app.shows('Personal');
    app.click('Household');
    await answer('/shared-account', { enabled });
    await answer('/members', people);
    await app.answerHousehold(data.entries, CATEGORIES, undefined, data);
    await vi.waitFor(() =>
      expect(rows()).toHaveLength((data.entries ?? []).length + (data.transfers ?? []).length),
    );
  }

  async function openForm(enabled: boolean, people = [ANA, BRUNO]): Promise<void> {
    app.click('Expense');
    await app.sheetShows('Household expense');
    await answer('/members', people);
    await answer('/shared-account', { enabled });
    await answer('/usual-split', {
      method: 'EQUAL',
      shares: [ANA, BRUNO].map(({ userId }) => ({ memberId: userId, percentage: null })),
      wasReset: false,
    });
    await app.sheetShows('Equally');
  }

  async function openSheet(
    enabled: boolean,
    positions: object[],
    people = [ANA, BRUNO],
  ): Promise<void> {
    app.click('Settle up');
    await app.sheetShows('Settle up');
    await answer('/positions', positions);
    await answer('/members', people);
    await answer('/shared-account', { enabled });
    await vi.waitFor(() => expect(picker('From')).not.toBeNull());
  }

  async function openSettings(): Promise<void> {
    app.click('Settings');
    await app.sheetShows('Usual split');
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
  });
  afterEach(() => {
    app.cleanUp();
    vi.useRealTimers();
  });

  it('is turned on by the owner in the settings', async () => {
    await start(false);
    await openSettings();
    await vi.waitFor(() => expect(setting()?.getAttribute('aria-checked')).toBe('false'));
    expect(app.text(setting())).toContain('Shared account');

    setting()!.click();
    const save = await request('PUT', `${URL}/shared-account`);
    expect(save.request.body).toEqual({ enabled: true });
    save.flush({ enabled: true });

    await vi.waitFor(() => expect(setting()!.getAttribute('aria-checked')).toBe('true'));
  });

  it('stays on while something is left to settle, and says why', async () => {
    await start(true, { positions: [BOTH_OWE_THE_RENT] });
    await openSettings();
    await answer('/shared-account', { enabled: true });
    await vi.waitFor(() => expect(setting()).not.toBeNull());

    setting()!.click();
    (await request('PUT', `${URL}/shared-account`)).flush(
      { code: 'finance.shared_account.not_settled' },
      { status: 400, statusText: 'Bad Request' },
    );

    await app.sheetShows('while something is left to settle');
    expect(setting()!.getAttribute('aria-checked')).toBe('true');
  });

  it('can be seen but not changed by the other members', async () => {
    await start(true, { role: 'MEMBER', people: BRUNO_OWNS });
    await openSettings();

    await app.sheetShows('Shared account');
    expect(setting()).toBeNull();
  });

  it('is not mentioned while it is off', async () => {
    await start(false, {
      role: 'MEMBER',
      people: BRUNO_OWNS,
      positions: [toSettle('5.00', '-5.00')],
    });
    await openForm(false, BRUNO_OWNS);
    expect(offered('Paid by')).toEqual(['Ana', 'Bruno']);
    app.clickInSheet('Close');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());
    await openSheet(false, [toSettle('5.00', '-5.00')], BRUNO_OWNS);
    expect(offered('From')).toEqual(['Ana', 'Bruno']);
    app.clickInSheet('Close');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());
    await openSettings();

    expect(app.text(document.body)).not.toMatch(/shared account/i);
  });

  it('pays an expense, and leftover cents go to who joined first', async () => {
    await start(true);
    await openForm(true);
    app.type('Amount', '10.01');
    app.clickInSheet('Housing');
    expect(chosen('Paid by')).toBe('Ana');
    choose('Paid by', 'Bruno');
    await vi.waitFor(() => expect(app.text(app.sheet())).toMatch(/Bruno\s*€5\.01/));
    choose('Paid by', 'Shared account');

    await vi.waitFor(() => expect(chosen('Paid by')).toBe('Shared account'));
    expect(app.text(app.sheet())).toMatch(/Ana\s*€5\.01/);
    saveButton().click();

    expect((await request('POST', `${URL}/entries`)).request.body).toMatchObject({
      payerId: null,
      paidFromSharedAccount: true,
      split: { method: 'EQUAL', memberIds: ['user-id', 'bruno-id'] },
    });
  });

  it('is named by the expenses and transfers in the list', async () => {
    await start(true, {
      entries: [RENT],
      transfers: [
        transfer('e5', 'user-id', null),
        transfer('e4', 'bruno-id', null),
        transfer('e3', null, 'user-id'),
        transfer('e2', null, 'bruno-id'),
      ],
    });

    expect(rows()[0]).toContain('You added to the shared account');
    expect(rows()[1]).toContain('Bruno added to the shared account');
    expect(rows()[2]).toContain('You took out of the shared account');
    expect(rows()[3]).toContain('Bruno took out of the shared account');
    expect(rows()[4]).toContain('Shared account · your share €400.00');

    await app.chooseLanguage('pt');
    await vi.waitFor(() => expect(rows()[0]).toContain('Pôs dinheiro na conta conjunta'));
  });

  it.each([
    [
      'Ana and Bruno still need to add to the shared account €800.00',
      toSettle('-400.00', '-400.00'),
    ],
    ['You still need to add to the shared account €5.00', toSettle('-5.00', '0.00')],
    ['Bruno still needs to add to the shared account €5.00', toSettle('0.00', '-5.00')],
    ['Bruno still needs to pay €50.00', toSettle('30.00', '-50.00')],
    ['Bruno owes you €40.00', toSettle('100.00', '-40.00')],
    ['You are ahead €100.00', toSettle('100.00', '0.00')],
    ['Bruno is ahead €100.00', toSettle('0.00', '100.00')],
    ['Ana and Bruno are ahead €30.00', toSettle('10.00', '20.00')],
  ])('leaves to settle "%s"', async (expected, positions) => {
    await start(true, { positions: [positions] });

    await vi.waitFor(() => expect(header()).toBe(expected));
  });

  it('is filled with the suggested transfer, and says what is left', async () => {
    await start(true, { positions: [BOTH_OWE_THE_RENT] });
    await openSheet(true, [BOTH_OWE_THE_RENT]);

    expect(offered('Suggested')).toEqual([
      'Ana to the shared account',
      'Bruno to the shared account',
    ]);
    expect(chosen('From')).toBe('Ana');
    expect(chosen('To')).toBe('Shared account');
    expect(arrow()).toBe('to');
    choose('To', 'Bruno');
    await vi.waitFor(() => expect(arrow()).toBe('pays'));
    choose('To', 'Shared account');
    await vi.waitFor(() => expect(arrow()).toBe('to'));
    expect(after()).toContain('Bruno still needs to add to the shared account €400.00');
    app.type('Amount', '300');
    await vi.waitFor(() => expect(after()).toContain('Ana and Bruno still need to add'));
    saveButton().click();

    expect((await request('POST', `${URL}/transfers`)).request.body).toMatchObject({
      ...sides('user-id', null),
      amount: '300',
    });
  });

  it('is never on both sides, and members can take money out', async () => {
    await start(true);
    await openSheet(true, []);
    expect(offered('From')).toEqual(['Ana', 'Bruno', 'Shared account']);
    choose('To', 'Shared account');
    await vi.waitFor(() => expect(chosen('To')).toBe('Shared account'));
    choose('From', 'Shared account');

    await vi.waitFor(() => expect(chosen('To')).toBe('Ana'));
    expect(offered('To')).toEqual(['Ana', 'Bruno']);
    app.type('Amount', '20');
    await vi.waitFor(() => expect(after()).toContain('You still need to add'));
    saveButton().click();

    expect((await request('POST', `${URL}/transfers`)).request.body).toMatchObject(
      sides(null, 'user-id'),
    );
  });

  it('keeps old records readable while it is off, and says how to change them', async () => {
    await start(false, { entries: [RENT], transfers: [transfer('e0', 'bruno-id', null)] });
    app.page.querySelector<HTMLElement>('pl-entry-row button')!.click();
    await app.sheetShows('Household expense');
    await answer('/members', [ANA, BRUNO]);
    await answer('/shared-account', { enabled: false });
    await vi.waitFor(() => expect(chosen('Paid by')).toBe('Shared account'));
    await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
    saveButton().click();
    (await request('PUT', `${URL}/entries/e1`)).flush(
      { code: 'finance.shared_account.off' },
      { status: 400, statusText: 'Bad Request' },
    );
    await app.sheetShows('The owner has to turn it on again in the settings.');
    app.clickInSheet('Close');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());

    app.page.querySelector<HTMLElement>('pl-transfer-row button')!.click();
    await app.sheetShows('Transfer');
    await answer('/members', [ANA, BRUNO]);
    await answer('/shared-account', { enabled: false });
    await vi.waitFor(() => expect(chosen('To')).toBe('Shared account'));
  });

  it('can be loaded again after a failure, which does not mention it', async () => {
    await start(false, { role: 'MEMBER' });
    app.click('Settle up');
    await app.sheetShows('Settle up');
    await answer('/positions', []);
    await answer('/members', [ANA, BRUNO]);
    (await request('GET', `${URL}/shared-account`)).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not load some household settings.');
    expect(app.text(document.body)).not.toMatch(/shared account/i);
    app.clickInSheet('Close');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());

    app.click('Expense');
    await app.sheetShows('Household expense');
    await answer('/members', [ANA, BRUNO]);
    (await request('GET', `${URL}/shared-account`)).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not load some household settings.');
    expect(app.text(document.body)).not.toMatch(/shared account/i);
    app.clickInSheet('Close');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());

    await openSettings();
    (await request('GET', `${URL}/shared-account`)).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not load some household settings.');
    expect(app.text(document.body)).not.toMatch(/shared account/i);
    app.clickInSheet('Try again');
    await answer('/shared-account', { enabled: true });
    await app.sheetShows('Shared account');
  });

  it('lets an owner without other members settle up with it', async () => {
    await start(true, { people: [ANA] });
    app.click('Settle up');
    await app.sheetShows('Settle up');
    await answer('/positions', []);
    await answer('/members', [ANA]);
    await answer('/shared-account', { enabled: true });

    await vi.waitFor(() => expect(chosen('To')).toBe('Shared account'));
  });
});
