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
const URL = '/api/spaces/household-id';
const DINNER = {
  id: 'e2',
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
  split: {
    method: 'EQUAL',
    shares: [{ memberId: 'bruno-id', amount: '10.00', percentage: null }],
  },
};
const transfer = (id: string, fromId: string, toId: string, date = '2026-12-19') => ({
  id,
  fromId,
  fromSharedAccount: false,
  toId,
  toSharedAccount: false,
  amount: '20.00',
  currency: 'EUR',
  date,
  addedBy: 'carla-id',
  locked: false,
});
const suggestion = (fromId: string, toId: string, amount: string) => ({
  fromId,
  fromSharedAccount: false,
  toId,
  toSharedAccount: false,
  amount,
});
const toSettle = (
  currency: string,
  ana: string,
  bruno: string,
  carla: string,
  ...suggestedTransfers: object[]
) => ({
  currency,
  positions: [
    { memberId: 'user-id', amount: ana },
    { memberId: 'bruno-id', amount: bruno },
    { memberId: 'carla-id', amount: carla },
  ],
  suggestedTransfers,
});
const BRUNO_OWES_25 = toSettle(
  'EUR',
  '25.00',
  '-25.00',
  '0.00',
  suggestion('bruno-id', 'user-id', '25.00'),
);

describe('Settling', () => {
  let app: AppHarness;

  const header = () =>
    Array.from(app.page.querySelectorAll<HTMLElement>('pl-to-settle section > *'), (part) =>
      app.text(part).trim(),
    ).join(' ');
  const members = () =>
    Array.from(app.page.querySelectorAll<HTMLElement>('pl-to-settle li'), (row) =>
      app.text(row).trim(),
    );
  const rows = () =>
    Array.from(app.page.querySelectorAll<HTMLElement>('pl-entry-list li'), (row) =>
      app.text(row).trim(),
    );
  const dot = () => app.page.querySelector('[aria-label="Something is left to settle"]');
  const saveButton = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const after = () => app.text(app.sheet()!.querySelector('.after')).trim();
  const picker = (label: string) =>
    app.sheet()!.querySelector<HTMLElement>(`[role="group"][aria-label="${label}"]`)!;
  const chosen = (label: string) =>
    app.text(picker(label).querySelector('[aria-pressed="true"] span')).trim();
  const choose = (label: string, name: string) =>
    Array.from(picker(label).querySelectorAll('button'))
      .find((button) => app.text(button).includes(name))!
      .click();
  const request = (method: string, url: string) =>
    vi.waitFor(() => app.http.expectOne({ method, url }));

  async function answerMembers(all: object[]): Promise<void> {
    await vi.waitFor(() => {
      const calls = app.http.match(`${URL}/members`).filter(({ cancelled }) => !cancelled);
      expect(calls).not.toEqual([]);
      calls.forEach((call) => call.flush(all));
    });
  }

  async function signIn(): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    (await app.call('/api/me')).flush({ ...ME, spaces: [...ME.spaces, HOUSEHOLD] });
    await app.shows('Personal');
  }

  async function start(
    positions: object[],
    { transfers = [], entries = [] }: { transfers?: object[]; entries?: object[] } = {},
    people = [ANA, BRUNO, CARLA],
  ): Promise<void> {
    await signIn();
    app.click('Household');
    await answerMembers(people);
    await app.answerHousehold(entries, CATEGORIES, undefined, { transfers, positions });
    await vi.waitFor(() => {
      app.http.match(`${URL}/members`).forEach((call) => call.flush(people));
      expect(members()).toHaveLength(people.length);
      expect(rows()).toHaveLength(entries.length + transfers.length);
    });
  }

  async function openSheet(positions: object[]): Promise<void> {
    app.click('Settle up');
    await app.sheetShows('Settle up');
    (await request('GET', `${URL}/positions`)).flush(positions);
    await answerMembers([ANA, BRUNO, CARLA]);
    await vi.waitFor(() => expect(picker('From')).not.toBeNull());
  }

  async function openTransfer(): Promise<void> {
    app.page.querySelector<HTMLElement>('pl-transfer-row button')!.click();
    await app.sheetShows('Transfer');
    await answerMembers([ANA, BRUNO, CARLA]);
    await vi.waitFor(() => expect(picker('From')).not.toBeNull());
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
  });
  afterEach(() => {
    app.cleanUp();
    vi.useRealTimers();
  });

  it('starts with who owes the user, then every member', async () => {
    await start([BRUNO_OWES_25]);

    await vi.waitFor(() => expect(header()).toContain('Bruno owes you €25.00'));
    expect(members()[0]).toContain('€25.00 ahead');
    expect(members()[1]).toContain('€25.00 to pay');
    expect(members()[2]).toContain('Settled');
  });

  it.each([
    ['You owe Bruno €5.00', toSettle('EUR', '-5.00', '5.00', '0.00')],
    ['You still need to pay €5.00', toSettle('EUR', '-5.00', '2.00', '3.00')],
    ['Bruno still needs to pay €5.00', toSettle('EUR', '0.00', '-5.00', '5.00')],
    ['Bruno and Carla still need to pay €5.10', toSettle('EUR', '5.10', '-5.00', '-0.10')],
  ])('says "%s"', async (expected, positions) => {
    await start([positions]);

    await vi.waitFor(() => expect(header()).toContain(expected));
  });

  it('keeps currencies apart, with the default one first', async () => {
    await start([toSettle('CHF', '-3.00', '3.00', '0.00'), BRUNO_OWES_25]);

    await vi.waitFor(() =>
      expect(header()).toMatch(/Bruno owes you €25\.00.*You owe Bruno CHF\s3\.00/),
    );
    expect(members()[0]).toMatch(/€25\.00 ahead.*CHF\s3\.00 to pay/);
  });

  it('says that all is settled, without a dot', async () => {
    await start([]);

    await vi.waitFor(() => expect(header()).toContain('All settled'));
    app.click('Personal');
    await app.shows('Income');
    expect(dot()).toBeNull();
  });

  it('shows a dot on the household from the personal side', async () => {
    await signIn();
    expect(dot()).toBeNull();
    (await app.call(`${URL}/positions`)).flush([BRUNO_OWES_25]);

    await vi.waitFor(() => expect(dot()).not.toBeNull());
  });

  it('addresses the user formally in Portuguese', async () => {
    await start([BRUNO_OWES_25]);
    await app.chooseLanguage('pt');

    await vi.waitFor(() => expect(header()).toMatch(/Bruno deve-lhe 25,00\s€/));
  });

  it('can load again after a failure', async () => {
    await signIn();
    (await app.call(`${URL}/positions`)).flush(null, UNAVAILABLE);
    app.click('Household');
    await answerMembers([ANA, BRUNO, CARLA]);
    // Opening the household already tries again.
    (await app.call(`${URL}/positions`)).flush(null, UNAVAILABLE);
    await vi.waitFor(() => expect(header()).toContain('could not load what is left to settle'));
    app.click('Try again', app.page.querySelector<HTMLElement>('pl-to-settle')!);
    (await app.call(`${URL}/positions`)).flush([BRUNO_OWES_25]);

    await vi.waitFor(() => expect(header()).toContain('Bruno owes you'));
  });

  it('cannot settle up alone', async () => {
    await start([], {}, [ANA]);

    expect(app.text(app.page.querySelector('pl-home-header'))).not.toContain('Settle up');
  });

  it('starts with the suggested transfer and says what is left while typing', async () => {
    await start([BRUNO_OWES_25]);
    await openSheet([BRUNO_OWES_25]);

    expect(app.field('Amount').value).toBe('25.00');
    expect(chosen('From')).toBe('Bruno');
    expect(chosen('To')).toBe('Ana');
    expect(after()).toContain('All settled');
    app.type('Amount', '20.50');
    await vi.waitFor(() => expect(after()).toContain('Bruno owes you €4.50'));
    app.type('Amount', '30');
    await vi.waitFor(() => expect(after()).toContain('You owe Bruno €5.00'));
    saveButton().click();

    const save = await request('POST', `${URL}/transfers`);
    expect(save.request.body).toMatchObject({
      fromId: 'bruno-id',
      toId: 'user-id',
      amount: '30',
      currency: 'EUR',
      date: '2026-12-20',
    });
    save.flush(transfer('t1', 'bruno-id', 'user-id'));
    await app.toasts('Transfer recorded');
    (await request('GET', `${URL}/positions`)).flush([toSettle('EUR', '-5.00', '5.00', '0.00')]);
    await vi.waitFor(() => expect(header()).toContain('You owe Bruno €5.00'));
  });

  it('does not suggest what another member has just recorded', async () => {
    await start([BRUNO_OWES_25]);
    await openSheet([]);

    expect(app.field('Amount').value).toBe('');
    expect(saveButton().disabled).toBe(true);
    await vi.waitFor(() => expect(header()).toContain('All settled'));
  });

  it('waits for the suggestion, also after a failure', async () => {
    await start([BRUNO_OWES_25]);
    app.click('Settle up');
    await app.sheetShows('Settle up');
    expect(app.field('Amount')).toBeNull();
    (await request('GET', `${URL}/positions`)).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not load what is left to settle.');
    app.clickInSheet('Try again');
    (await request('GET', `${URL}/positions`)).flush([BRUNO_OWES_25]);

    await vi.waitFor(() => expect(app.field('Amount')?.value).toBe('25.00'));
  });

  it('counts a transfer once after a lost response', async () => {
    await start([BRUNO_OWES_25]);
    await openSheet([BRUNO_OWES_25]);
    saveButton().click();
    (await request('POST', `${URL}/transfers`)).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not save it.');
    // It was stored after all.
    (await request('GET', `${URL}/positions`)).flush([]);
    await vi.waitFor(() => expect(header()).toContain('All settled'));

    expect(after()).toContain('All settled');
  });

  it("offers every suggestion, the user's own first", async () => {
    const positions = [
      toSettle(
        'EUR',
        '-10.00',
        '-20.00',
        '30.00',
        suggestion('bruno-id', 'carla-id', '20.00'),
        suggestion('user-id', 'carla-id', '10.00'),
      ),
    ];
    await start(positions);
    await openSheet(positions);

    expect(chosen('From')).toBe('Ana');
    expect(app.field('Amount').value).toBe('10.00');
    choose('Suggested', 'Bruno to Carla');

    await vi.waitFor(() => expect(app.field('Amount').value).toBe('20.00'));
    expect(chosen('From')).toBe('Bruno');
    expect(after()).toContain('You owe Carla €10.00');
  });

  it('can change the people, who are never the same', async () => {
    await start([BRUNO_OWES_25]);
    await openSheet([BRUNO_OWES_25]);

    choose('From', 'Ana');
    await vi.waitFor(() => expect(chosen('To')).toBe('Bruno'));
    expect(app.text(picker('To'))).not.toContain('Ana');
    choose('From', 'Carla');
    await vi.waitFor(() => expect(chosen('From')).toBe('Carla'));

    expect(chosen('To')).toBe('Bruno');
    expect(after()).toContain('Bruno still needs to pay €50.00');
  });

  it('needs an amount when nothing is suggested', async () => {
    await start([]);
    await openSheet([]);

    expect(saveButton().disabled).toBe(true);
    app.type('Amount', '5');
    await vi.waitFor(() => expect(saveButton().disabled).toBe(false));
    expect(after()).toContain('Bruno owes you €5.00');
  });

  it('sends the same save ID after a lost response', async () => {
    await start([BRUNO_OWES_25]);
    await openSheet([BRUNO_OWES_25]);
    saveButton().click();
    const first = await request('POST', `${URL}/transfers`);
    first.flush(null, UNAVAILABLE);
    await app.sheetShows('We could not save it.');
    saveButton().click();

    const second = await request('POST', `${URL}/transfers`);
    expect(first.request.body.saveId).toBeTruthy();
    expect(second.request.body.saveId).toBe(first.request.body.saveId);
  });

  it('lists transfers with the expenses, newest first', async () => {
    await start([], {
      entries: [DINNER],
      transfers: [
        transfer('e3', 'bruno-id', 'user-id'),
        transfer('e1', 'user-id', 'carla-id'),
        transfer('e0', 'carla-id', 'bruno-id', '2026-12-18'),
      ],
    });

    expect(rows()[0]).toMatch(/^Bruno paid you\s*Transfer\s*€20\.00$/);
    expect(rows()[1]).toContain('Mercado Azul');
    expect(rows()[2]).toContain('You paid Carla');
    expect(rows()[3]).toContain('Carla paid Bruno');
  });

  it('changes a transfer from the list', async () => {
    await start([toSettle('EUR', '5.00', '-5.00', '0.00')], {
      transfers: [transfer('t1', 'bruno-id', 'user-id')],
    });
    await openTransfer();

    expect(app.field('Amount').value).toBe('20.00');
    expect(app.text(app.sheet())).toContain('Added by Carla');
    expect(after()).toContain('Bruno owes you €5.00');
    app.type('Amount', '25');
    await vi.waitFor(() => expect(after()).toContain('All settled'));
    await app.chooseDate('2026-11-30');
    saveButton().click();

    const save = await request('PUT', `${URL}/transfers/t1`);
    expect(save.request.body).toEqual({
      fromId: 'bruno-id',
      fromSharedAccount: false,
      toId: 'user-id',
      toSharedAccount: false,
      amount: '25',
      currency: 'EUR',
      date: '2026-11-30',
    });
    save.flush(transfer('t1', 'bruno-id', 'user-id'));
    await app.toasts('Transfer moved to November 2026');
  });

  it('deletes a transfer after asking', async () => {
    await start([], { transfers: [transfer('t1', 'bruno-id', 'user-id')] });
    await openTransfer();
    app.clickInSheet('Delete');
    await app.sheetShows('Delete this transfer?');
    app.clickInSheet('Yes, delete');

    (await request('DELETE', `${URL}/transfers/t1`)).flush(null);
    await app.toasts('Transfer deleted');
    await request('GET', `${URL}/positions`);
  });

  it('says when someone else already deleted the transfer', async () => {
    await start([], { transfers: [transfer('t1', 'bruno-id', 'user-id')] });
    await openTransfer();
    saveButton().click();
    (await request('PUT', `${URL}/transfers/t1`)).flush(
      { code: 'finance.transfer.not_found' },
      { status: 404, statusText: 'Not Found' },
    );

    await app.sheetShows('This transfer no longer exists.');
    await request('GET', `${URL}/positions`);
  });
});
