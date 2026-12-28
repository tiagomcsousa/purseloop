import { HttpRequest } from '@angular/common/http';
import { AppHarness, ME, UNAVAILABLE } from '../../testing/app-harness';

const HOUSEHOLD = {
  id: 'household-id',
  type: 'HOUSEHOLD',
  role: 'MEMBER',
  defaultCurrency: 'EUR',
  name: 'Home',
  displayName: 'Ana',
};
const ANA = { userId: 'user-id', displayName: 'Ana', role: 'MEMBER' };
const BRUNO = { userId: 'bruno-id', displayName: 'Bruno', role: 'MEMBER' };
const CARLA = { userId: 'carla-id', displayName: 'Carla', role: 'MEMBER' };
const owner = (member: typeof ANA) => ({ ...member, role: 'OWNER' });
const HOME = '/api/spaces/household-id';
const EXPENSE = {
  id: 'e1',
  kind: 'EXPENSE',
  amount: '10.00',
  currency: 'EUR',
  date: '2026-12-19',
  categoryId: 'food',
  counterparty: 'Mercado Azul',
  description: 'Dinner',
  payerId: 'bruno-id',
  paidFromSharedAccount: false,
  addedBy: 'user-id',
  locked: false,
  split: {
    method: 'EQUAL',
    shares: [
      { memberId: 'user-id', amount: '5.00', percentage: null },
      { memberId: 'bruno-id', amount: '5.00', percentage: null },
    ],
  },
};
const LOCKED_EXPENSE = { ...EXPENSE, locked: true };
const LOCKED_TRANSFER = {
  id: 'e2',
  fromId: 'user-id',
  fromSharedAccount: false,
  toId: 'bruno-id',
  toSharedAccount: false,
  amount: '20.00',
  currency: 'EUR',
  date: '2026-12-18',
  addedBy: 'user-id',
  locked: true,
};
const SHARE = {
  entryId: 'e1',
  spaceId: 'household-id',
  amount: '5.00',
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
const toSettle = (currency: string, ana: string, bruno: string) => ({
  currency,
  positions: [
    { memberId: 'user-id', amount: ana },
    { memberId: 'bruno-id', amount: bruno },
  ],
  suggestedTransfers: [
    {
      fromId: 'user-id',
      fromSharedAccount: false,
      toId: 'bruno-id',
      toSharedAccount: false,
      amount: '12.00',
    },
  ],
});

describe('Leaving a household', () => {
  let app: AppHarness;
  let answers: Record<string, unknown>;

  const household = (changes: object = {}) => ({
    ...ME,
    spaces: [...ME.spaces, { ...HOUSEHOLD, ...changes }],
  });
  const isUsed = ({ method, url }: HttpRequest<unknown>) => method === 'GET' && url in answers;
  /** Answers everything that the app loads on the way. */
  const eventually = (check: () => void) =>
    vi.waitFor(
      () => {
        app.http
          .match(isUsed)
          .filter(({ cancelled }) => !cancelled)
          .forEach((call) => call.flush(answers[call.request.url] as object));
        check();
      },
      { timeout: 4000 },
    );
  const shows = (text: string) => eventually(() => expect(app.text()).toContain(text));
  const sheetShows = (text: string) =>
    eventually(() => expect(app.text(app.sheet())).toContain(text));
  const toasts = (text: string) =>
    eventually(() =>
      expect(
        Array.from(document.querySelectorAll('ion-toast'), ({ message }) => message),
      ).toContain(text),
    );
  const request = (method: string, url: string) =>
    vi.waitFor(() => app.http.expectOne({ method, url }));
  const done = { status: 204, statusText: 'No Content' };
  const refused = (code: string, status = 400) =>
    [{ code }, { status, statusText: 'Refused' }] as const;
  const buttons = (within: HTMLElement | null) =>
    Array.from(within?.querySelectorAll('button') ?? [], (button) =>
      (button.getAttribute('aria-label') ?? app.text(button)).trim(),
    );

  /** What the backend answers from now on for someone who is in no household. */
  function outside(): void {
    answers = {
      ...answers,
      '/api/me': ME,
      '/api/spaces/space-id/entries': page({ shares: [SHARE] }),
    };
  }

  async function start(members: object[], changes: object = {}): Promise<void> {
    const me = members.find((each) => (each as typeof ANA).userId === 'user-id') as typeof ANA;
    answers = {
      '/api/me': household({ role: me.role }),
      '/api/spaces/space-id/entries': page(),
      '/api/spaces/space-id/categories': [],
      '/api/spaces/space-id/summary': { totals: [], categories: [] },
      [`${HOME}/members`]: members,
      [`${HOME}/former-members`]: [],
      [`${HOME}/entries`]: page(),
      [`${HOME}/categories`]: [
        {
          id: 'food',
          kind: 'EXPENSE',
          starterKey: 'GROCERIES',
          name: null,
          icon: 'DOTS',
          colour: 'GREY',
          archived: false,
        },
      ],
      [`${HOME}/summary`]: { totals: [], categories: [] },
      [`${HOME}/positions`]: [],
      [`${HOME}/invitations`]: [],
      [`${HOME}/shared-account`]: { enabled: false },
      [`${HOME}/counterparties`]: [],
      [`${HOME}/usual-split`]: { method: 'EQUAL', shares: [], wasReset: false },
      ...changes,
    };
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    await shows('Personal');
    await eventually(() => expect(app.page.querySelector('pl-entry-list .empty')).not.toBeNull());
  }

  async function openHousehold(): Promise<void> {
    app.click('Household');
    await eventually(() => {
      expect(app.text(app.page.querySelector('pl-household-members, pl-to-settle'))).toContain(
        'Ana',
      );
      expect(app.page.querySelector('pl-entry-list li, pl-entry-list .empty')).not.toBeNull();
    });
  }

  async function openMembers(members: object[], changes: object = {}): Promise<void> {
    await start(members, changes);
    await openHousehold();
    const label = buttons(app.page).find((each) => each.startsWith('Members'))!;
    app.click(label);
    await sheetShows('Leave household');
    // The sheet takes the focus once it is open, which could take it from the next step.
    await eventually(() => expect(app.sheet()!.contains(document.activeElement)).toBe(true));
  }

  async function confirmLeaving(): Promise<void> {
    app.clickInSheet('Leave household');
    await sheetShows('Leave “Home”?');
    app.clickInSheet('Yes, leave');
  }

  async function isInPersonalSpace(): Promise<void> {
    await eventually(() => {
      expect(app.sheet()).toBeNull();
      expect(app.text(app.page.querySelector('pl-share-row'))).toContain('Mercado Azul');
    });
    expect(app.page.querySelector('pl-share-row button')).toBeNull();
    app.click('Household');
    await shows('Create a household');
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
  });
  afterEach(() => {
    app.cleanUp();
    vi.useRealTimers();
  });

  it('asks first, and then shows the personal space with read-only shares', async () => {
    await openMembers([owner(BRUNO), ANA]);
    app.clickInSheet('Leave household');
    await sheetShows('Leave “Home”?');
    app.http.expectNone({ method: 'DELETE' });

    app.clickInSheet('Yes, leave');
    const leave = await request('DELETE', `${HOME}/members/user-id`);
    outside();
    leave.flush(null, done);

    await toasts('You left “Home”');
    await isInPersonalSpace();
  });

  it('changes nothing when the user cancels, and keeps the focus', async () => {
    await openMembers([owner(BRUNO), ANA]);
    app.clickInSheet('Leave household');
    await sheetShows('Leave “Home”?');

    app.clickInSheet('Cancel');

    await eventually(() =>
      expect(app.text(document.activeElement as HTMLElement)).toContain('Leave household'),
    );
    app.http.expectNone({ method: 'DELETE' });
  });

  it('works although the user could not be loaded again', async () => {
    await openMembers([owner(BRUNO), ANA]);
    await confirmLeaving();
    const leave = await request('DELETE', `${HOME}/members/user-id`);
    outside();
    delete answers['/api/me'];
    leave.flush(null, done);
    (await request('GET', '/api/me')).flush(null, UNAVAILABLE);

    await toasts('You left “Home”');
    await isInPersonalSpace();
  });

  it('works when the answer was lost', async () => {
    await openMembers([owner(BRUNO), ANA]);
    await confirmLeaving();
    const leave = await request('DELETE', `${HOME}/members/user-id`);
    outside();
    leave.flush(null, UNAVAILABLE);

    await toasts('You left “Home”');
    await isInPersonalSpace();
  });

  it('works on another try after everything was unavailable', async () => {
    await openMembers([owner(BRUNO), ANA]);
    await confirmLeaving();
    delete answers['/api/me'];
    (await request('DELETE', `${HOME}/members/user-id`)).flush(null, UNAVAILABLE);
    (await request('GET', '/api/me')).flush(null, UNAVAILABLE);
    await sheetShows('We could not save it.');

    await confirmLeaving();
    outside();
    (await request('DELETE', `${HOME}/members/user-id`)).flush(
      ...refused('identity.space.not_found', 404),
    );

    await toasts('You left “Home”');
    await isInPersonalSpace();
  });

  it('shows what is left to settle in each currency, and leads to settling it', async () => {
    await openMembers([owner(BRUNO), ANA], {
      [`${HOME}/positions`]: [toSettle('EUR', '-12.00', '12.00'), toSettle('GBP', '3.50', '-3.50')],
    });

    app.clickInSheet('Leave household');

    await sheetShows('You can leave once you have nothing left to settle.');
    const panel = app.text(app.sheet()!.querySelector('pl-unsettled'));
    expect(panel).toContain('€12.00 to pay');
    expect(panel).toContain('£3.50 ahead');
    app.http.expectNone({ method: 'DELETE' });
    app.clickInSheet('Settle up');
    await eventually(() =>
      expect(app.sheet()?.querySelector('pl-settle-sheet pl-amount-field')).toBeTruthy(),
    );
  });

  it('shows what is left when only the backend knew it', async () => {
    await openMembers([owner(BRUNO), ANA]);
    await confirmLeaving();
    answers[`${HOME}/positions`] = [toSettle('EUR', '-12.00', '12.00')];
    (await request('DELETE', `${HOME}/members/user-id`)).flush(
      ...refused('finance.member.not_settled'),
    );

    await sheetShows('€12.00 to pay');
    expect(buttons(app.sheet())).toContain('Settle up');
  });

  it('needs another owner first', async () => {
    await openMembers([owner(ANA), BRUNO]);

    app.clickInSheet('Leave household');

    await sheetShows('Make someone else the owner first.');
    app.http.expectNone({ method: 'DELETE' });
  });

  describe('as its last member', () => {
    const CLOSE = `${HOME}/members/user-id?closeHousehold=true`;

    async function confirmClosing(): Promise<void> {
      app.clickInSheet('Leave household');
      await sheetShows('Close “Home” for good?');
      app.clickInSheet('Yes, close it');
    }

    it('warns that it closes for good, and then shows the personal space', async () => {
      await openMembers([owner(ANA)]);
      app.clickInSheet('Leave household');
      await sheetShows('Close “Home” for good?');
      await sheetShows('nobody can open it again');
      app.http.expectNone({ method: 'DELETE' });

      app.clickInSheet('Yes, close it');
      const closing = await request('DELETE', CLOSE);
      outside();
      closing.flush(null, done);

      await toasts('“Home” is closed');
      await isInPersonalSpace();
    });

    it('changes nothing when the user cancels, and keeps the focus', async () => {
      await openMembers([owner(ANA)]);
      app.clickInSheet('Leave household');
      await sheetShows('Close “Home” for good?');

      app.clickInSheet('Cancel');

      await eventually(() =>
        expect(app.text(document.activeElement as HTMLElement)).toContain('Leave household'),
      );
      app.http.expectNone({ method: 'DELETE' });
    });

    it('works when the answer was lost', async () => {
      await openMembers([owner(ANA)]);
      await confirmClosing();
      const closing = await request('DELETE', CLOSE);
      outside();
      closing.flush(null, UNAVAILABLE);

      await toasts('“Home” is closed');
      await isInPersonalSpace();
    });

    it('needs everything settled with the shared account first', async () => {
      await openMembers([owner(ANA)], {
        [`${HOME}/shared-account`]: { enabled: true },
        [`${HOME}/positions`]: [
          {
            currency: 'EUR',
            positions: [{ memberId: 'user-id', amount: '5.00' }],
            suggestedTransfers: [],
          },
        ],
      });

      app.clickInSheet('Leave household');

      await sheetShows('€5.00 ahead');
      app.http.expectNone({ method: 'DELETE' });
    });

    it('does not close when someone has just joined, and shows them', async () => {
      await openMembers([owner(ANA)]);
      await confirmClosing();
      answers[`${HOME}/members`] = [owner(ANA), BRUNO];
      (await request('DELETE', CLOSE)).flush(...refused('identity.household.owner_cannot_leave'));

      await sheetShows('The owner cannot leave while there are other members.');
      await eventually(() => expect(buttons(app.sheet())).toContain('Remove Bruno'));
    });

    it('is asked again when the others left and the app did not know', async () => {
      await openMembers([owner(BRUNO), ANA]);
      await confirmLeaving();
      answers['/api/me'] = household({ role: 'OWNER' });
      answers[`${HOME}/members`] = [owner(ANA)];
      (await request('DELETE', `${HOME}/members/user-id`)).flush(
        ...refused('identity.household.last_member'),
      );

      await sheetShows('You are now the only member');
      await eventually(() =>
        expect(app.text(app.sheet()!.querySelector('pl-member-list'))).not.toContain('Bruno'),
      );
      await confirmClosing();
      await request('DELETE', CLOSE);
    });
  });

  it('is not offered to a member for others', async () => {
    await openMembers([owner(BRUNO), ANA, CARLA]);

    expect(buttons(app.sheet()).filter((each) => /Bruno|Carla/.test(each))).toEqual([]);
  });

  it('can be decided by the owner, who removes a member', async () => {
    await openMembers([owner(ANA), BRUNO]);
    app.clickInSheet('Remove Bruno');
    await sheetShows('Remove Bruno?');
    app.http.expectNone({ method: 'DELETE' });

    app.clickInSheet('Yes, remove');
    const removal = await request('DELETE', `${HOME}/members/bruno-id`);
    answers[`${HOME}/members`] = [owner(ANA)];
    answers[`${HOME}/former-members`] = [{ userId: 'bruno-id', displayName: 'Bruno' }];
    answers[`${HOME}/usual-split`] = { method: 'EQUAL', shares: [], wasReset: true };
    answers[`${HOME}/entries`] = page({ entries: [LOCKED_EXPENSE] });
    removal.flush(null, done);

    await toasts('Bruno is no longer in the household');
    await eventually(() => {
      expect(app.text(app.sheet()!.querySelector('pl-member-list'))).not.toContain('Bruno');
      expect(app.sheet()!.contains(document.activeElement)).toBe(true);
    });
    await shows('Your usual split is equal again because someone joined or left.');
    await shows('Paid by Bruno');
  });

  it('counts as done when the member had already gone', async () => {
    await openMembers([owner(ANA), BRUNO]);
    app.clickInSheet('Remove Bruno');
    await sheetShows('Remove Bruno?');
    app.clickInSheet('Yes, remove');
    answers[`${HOME}/members`] = [owner(ANA)];
    (await request('DELETE', `${HOME}/members/bruno-id`)).flush(
      ...refused('identity.household.member_not_found', 404),
    );

    await toasts('Bruno is no longer in the household');
  });

  it('shows the owner what a member still has to settle', async () => {
    await openMembers([owner(ANA), BRUNO], {
      [`${HOME}/positions`]: [toSettle('EUR', '12.00', '-12.00')],
    });

    app.clickInSheet('Remove Bruno');

    await sheetShows('Bruno can only be removed once they have nothing left to settle.');
    expect(app.text(app.sheet()!.querySelector('pl-unsettled'))).toContain('€12.00 to pay');
    app.http.expectNone({ method: 'DELETE' });
  });

  it('is possible after someone else became the owner', async () => {
    await openMembers([owner(ANA), BRUNO]);
    app.clickInSheet('Make owner: Bruno');
    await sheetShows('Make Bruno the owner?');
    app.clickInSheet('Yes, change the owner');
    const change = await request('PUT', `${HOME}/owner`);
    expect(change.request.body).toEqual({ userId: 'bruno-id' });
    answers['/api/me'] = household();
    answers[`${HOME}/members`] = [ANA, owner(BRUNO)];
    change.flush(null, done);

    await toasts('Bruno is now the owner');
    await eventually(() => {
      expect(buttons(app.sheet())).not.toContain('Remove Bruno');
      expect(app.text(app.sheet())).not.toContain('Invite someone');
    });
    app.clickInSheet('Leave household');
    await sheetShows('Leave “Home”?');
  });

  it('counts a change of owner as done when its answer was lost', async () => {
    await openMembers([owner(ANA), BRUNO]);
    app.clickInSheet('Make owner: Bruno');
    await sheetShows('Make Bruno the owner?');
    app.clickInSheet('Yes, change the owner');
    answers['/api/me'] = household();
    answers[`${HOME}/members`] = [ANA, owner(BRUNO)];
    (await request('PUT', `${HOME}/owner`)).flush(...refused('identity.space.owner_only', 403));

    await toasts('Bruno is now the owner');
  });

  it('takes the links that the owner has just made with it', async () => {
    await openMembers([owner(ANA), BRUNO]);
    app.clickInSheet('Create a link');
    const link = {
      id: 'new',
      createdAt: '2026-12-20T10:00:00Z',
      expiresAt: '2026-12-27T10:00:00Z',
    };
    answers[`${HOME}/invitations`] = [link];
    (await request('POST', `${HOME}/invitations`)).flush({ ...link, secret: 'the-secret' });
    await sheetShows('Share it now.');
    await sheetShows('Links not used yet');
    app.clickInSheet('Remove Bruno');
    await sheetShows('Links not used yet stop working.');

    app.clickInSheet('Yes, remove');
    const removal = await request('DELETE', `${HOME}/members/bruno-id`);
    answers[`${HOME}/members`] = [owner(ANA)];
    answers[`${HOME}/invitations`] = [];
    removal.flush(null, done);

    await eventually(() => {
      expect(app.text(app.sheet())).not.toContain('Share it now.');
      expect(app.text(app.sheet())).not.toContain('Links not used yet');
    });
  });

  it('follows the owner of the member list when they changed on another device', async () => {
    await start([owner(ANA), BRUNO]);
    await openHousehold();
    answers[`${HOME}/members`] = [ANA, owner(BRUNO)];
    app.click('Members and invitations');

    await eventually(() => {
      const rows = Array.from(app.sheet()?.querySelectorAll<HTMLElement>('li') ?? [], (row) =>
        app.text(row),
      );
      expect(rows.filter((row) => row.includes('Owner'))).toHaveLength(1);
      expect(rows[1]).toContain('Owner');
      expect(app.text(app.sheet())).not.toContain('Invite someone');
    });
    app.clickInSheet('Close');
    await eventually(() => expect(app.sheet()).toBeNull());
    app.click('Settings');
    await sheetShows('Name of the household');
    expect(buttons(app.sheet()).filter((each) => each.includes('Name of the household'))).toEqual(
      [],
    );
  });

  it('keeps an unsaved personal entry when someone else removed the user', async () => {
    await start([owner(BRUNO), ANA]);
    app.click('Expense');
    await eventually(() => expect(app.sheet()?.querySelector('pl-entry-form')).toBeTruthy());
    app.type('Amount', '12.34');
    outside();

    document.dispatchEvent(new Event('visibilitychange'));

    await toasts('You are no longer in “Home”');
    await eventually(() =>
      expect(app.text(app.page.querySelector('pl-share-row'))).toContain('Mercado Azul'),
    );
    expect(app.field('Amount').value).toBe('12.34');
  });

  it('closes a household expense that was opened from the personal space', async () => {
    await start([owner(BRUNO), ANA], { [`${HOME}/entries/e1`]: EXPENSE });
    answers['/api/spaces/space-id/entries'] = page({ shares: [SHARE] });
    document.dispatchEvent(new Event('visibilitychange'));
    await eventually(() => expect(app.page.querySelector('pl-share-row button')).not.toBeNull());
    app.page.querySelector<HTMLElement>('pl-share-row button')!.click();
    await eventually(() => expect(buttons(app.sheet())).toContain('Delete'));
    outside();

    document.dispatchEvent(new Event('visibilitychange'));

    await toasts('You are no longer in “Home”');
    await isInPersonalSpace();
  });

  it('leaves the settings open, without what belongs to the household', async () => {
    await start([owner(ANA), BRUNO]);
    app.click('Settings');
    await sheetShows('Name of the household');
    const row = Array.from(app.sheet()!.querySelectorAll('button')).find((each) =>
      app.text(each).includes('Name of the household'),
    )!;
    row.click();
    await eventually(() => expect(app.sheet()!.querySelector('pl-name-editor')).toBeTruthy());
    outside();

    document.dispatchEvent(new Event('visibilitychange'));

    await toasts('You are no longer in “Home”');
    await sheetShows('Personal space');
    expect(app.text(app.sheet())).not.toContain('Name of the household');
  });

  describe('is noticed while something is saved for whoever left', () => {
    const chosen = (label: string) =>
      app.text(
        app.sheet()!.querySelector(`[role="group"][aria-label="${label}"] [aria-pressed="true"]`),
      );
    const choose = (label: string, name: string) =>
      Array.from(
        app.sheet()!.querySelectorAll<HTMLElement>(`[role="group"][aria-label="${label}"] button`),
      )
        .find((button) => app.text(button).includes(name))!
        .click();
    const save = () =>
      vi.waitFor(() => {
        const button = app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
        expect(button.disabled).toBe(false);
        button.click();
      });

    async function fillExpensePaidByBruno(): Promise<void> {
      await start([owner(ANA), BRUNO], {
        [`${HOME}/usual-split`]: {
          method: 'EQUAL',
          shares: ['user-id', 'bruno-id'].map((memberId) => ({ memberId, percentage: null })),
          wasReset: false,
        },
      });
      await openHousehold();
      app.click('Expense');
      await eventually(() => expect(buttons(app.sheet())).toContain('Groceries'));
      await eventually(() => expect(app.text(app.sheet())).toContain('Bruno'));
      app.type('Amount', '12.34');
      app.clickInSheet('Groceries');
      choose('Paid by', 'Bruno');
      await eventually(() => expect(chosen('Paid by')).toContain('Bruno'));
    }

    it('and keeps what the user typed in an expense', async () => {
      await fillExpensePaidByBruno();
      await save();
      const adding = await request('POST', `${HOME}/entries`);
      answers[`${HOME}/members`] = [owner(ANA)];
      adding.flush(...refused('finance.entry.payer_not_member'));

      await sheetShows('Whoever paid is no longer in the household. Choose someone else.');
      await eventually(() => expect(app.text(app.sheet())).not.toContain('B Bruno'));
      expect(app.field('Amount').value).toBe('12.34');
      choose('Paid by', 'Ana');
      await eventually(() => expect(chosen('Paid by')).toContain('Ana'));
      await save();
      expect((await request('POST', `${HOME}/entries`)).request.body).toMatchObject({
        payerId: 'user-id',
        split: { method: 'EQUAL', memberIds: ['user-id'] },
      });
    });

    it('and shows an expense that was stored although the answer was lost', async () => {
      await fillExpensePaidByBruno();
      await save();
      (await request('POST', `${HOME}/entries`)).flush(null, UNAVAILABLE);
      await sheetShows('We could not save it.');
      await save();
      answers[`${HOME}/entries`] = page({ entries: [LOCKED_EXPENSE] });
      (await request('POST', `${HOME}/entries`)).flush(...refused('finance.entry.locked'));

      await sheetShows('someone in it is no longer in the household');
      await shows('Mercado Azul');
    });

    it('and keeps what the user typed in a transfer', async () => {
      await start([owner(ANA), BRUNO, CARLA]);
      await openHousehold();
      app.click('Settle up');
      await eventually(() => expect(chosen('To')).toContain('Bruno'));
      app.type('Amount', '12.34');
      await save();
      const adding = await request('POST', `${HOME}/transfers`);
      answers[`${HOME}/members`] = [owner(ANA), CARLA];
      adding.flush(...refused('finance.transfer.not_member'));

      await sheetShows('One of these people is no longer in the household.');
      await eventually(() => expect(buttons(app.sheet()).join()).not.toContain('Bruno'));
      expect(app.field('Amount').value).toBe('12.34');
    });
  });

  it('is noticed when the user comes back after someone removed them', async () => {
    await start([owner(BRUNO), ANA]);
    await openHousehold();
    outside();

    document.dispatchEvent(new Event('visibilitychange'));

    await toasts('You are no longer in “Home”');
    await isInPersonalSpace();
  });

  it('is noticed when something of the household is no longer found', async () => {
    await start([owner(BRUNO), ANA], { [`${HOME}/entries`]: page({ entries: [EXPENSE] }) });
    await openHousehold();
    app.page.querySelector<HTMLElement>('pl-entry-row button')!.click();
    await eventually(() => expect(buttons(app.sheet())).toContain('Delete'));
    app.clickInSheet('Delete');
    await sheetShows('Delete this entry?');
    outside();
    app.clickInSheet('Yes, delete');
    (await request('DELETE', `${HOME}/entries/e1`)).flush(
      ...refused('identity.space.not_found', 404),
    );

    await toasts('You are no longer in “Home”');
    await isInPersonalSpace();
  });

  describe('locks what involves the former member', () => {
    const LEFT = {
      [`${HOME}/former-members`]: [{ userId: 'bruno-id', displayName: 'Bruno' }],
      [`${HOME}/entries`]: page({ entries: [LOCKED_EXPENSE], transfers: [LOCKED_TRANSFER] }),
      [`${HOME}/entries/e1`]: LOCKED_EXPENSE,
    };
    const isReadOnly = () => {
      expect(app.sheet()!.querySelector('input, select, form')).toBeNull();
      expect(buttons(app.sheet())).toEqual(['Close']);
    };

    it('and still shows an expense with their name', async () => {
      await start([owner(ANA)], LEFT);
      await openHousehold();
      await shows('Paid by Bruno');
      app.page.querySelector<HTMLElement>('pl-entry-row button')!.click();

      await sheetShows('someone in it is no longer in the household');
      const sheet = app.text(app.sheet());
      for (const text of ['€10.00', 'Mercado Azul', 'Groceries', 'Dinner', 'Added by Ana']) {
        expect(sheet).toContain(text);
      }
      expect(sheet).toMatch(/Paid by\s*Bruno/);
      expect(sheet).toMatch(/Bruno\s*€5\.00/);
      isReadOnly();
    });

    it('and still shows a transfer with their name', async () => {
      await start([owner(ANA)], LEFT);
      await openHousehold();
      await shows('You paid Bruno');
      app.page.querySelector<HTMLElement>('pl-transfer-row button')!.click();

      await sheetShows('someone in it is no longer in the household');
      expect(app.text(app.sheet())).toContain('€20.00');
      isReadOnly();
    });

    it('also from a share in the personal space', async () => {
      await start([owner(ANA)], LEFT);
      answers['/api/spaces/space-id/entries'] = page({ shares: [SHARE] });
      document.dispatchEvent(new Event('visibilitychange'));
      await eventually(() => expect(app.page.querySelector('pl-share-row button')).not.toBeNull());
      app.page.querySelector<HTMLElement>('pl-share-row button')!.click();

      await sheetShows('someone in it is no longer in the household');
      await sheetShows('Groceries');
      isReadOnly();
    });

    it('and never offers them for something new', async () => {
      await start([owner(ANA)], LEFT);
      await openHousehold();
      await shows('Paid by Bruno');
      app.click('Expense');

      await sheetShows('Paid by');
      await eventually(() => expect(app.sheet()!.querySelector('pl-split-fields')).toBeTruthy());
      expect(app.text(app.sheet())).not.toContain('Bruno');
    });

    it('and says so when someone left while the expense was open', async () => {
      await start([owner(ANA), BRUNO], { [`${HOME}/entries`]: page({ entries: [EXPENSE] }) });
      await openHousehold();
      app.page.querySelector<HTMLElement>('pl-entry-row button')!.click();
      await eventually(() => expect(buttons(app.sheet())).toContain('Delete'));
      app.clickInSheet('Delete');
      await sheetShows('Delete this entry?');
      app.clickInSheet('Yes, delete');
      (await request('DELETE', `${HOME}/entries/e1`)).flush(...refused('finance.entry.locked'));

      await sheetShows('someone in it is no longer in the household');
    });
  });

  it('is shown in Portuguese too, without an article before a name', async () => {
    await openMembers([owner(ANA), BRUNO]);
    await app.chooseLanguage('pt');
    await sheetShows('Sair da casa');

    app.clickInSheet('Remover Bruno');

    await sheetShows('Remover Bruno?');
  });

  it('warns in Portuguese too that the household closes', async () => {
    await openMembers([owner(ANA)]);
    await app.chooseLanguage('pt');
    await sheetShows('Sair da casa');

    app.clickInSheet('Sair da casa');

    await sheetShows('Fechar a casa “Home” para sempre?');
  });
});
