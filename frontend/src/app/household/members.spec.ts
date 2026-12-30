import { AppHarness, UNAVAILABLE } from '../../testing/app-harness';
import { BRUNO, householdSpace, member } from '../../testing/household-data';
import { waitFor } from '../../testing/wait-for';

const ANA = member('user-id', 'Ana', 'OWNER');
const MEMBERS = '/api/spaces/household-id/members';
const INVITATIONS = '/api/spaces/household-id/invitations';
const OLD = {
  id: 'old',
  createdAt: '2026-12-20T10:00:00Z',
  expiresAt: '2026-12-27T10:00:00Z',
};
const NEW = {
  id: 'new',
  createdAt: '2026-12-26T10:00:00Z',
  expiresAt: '2027-01-02T10:00:00Z',
};
const LINK = `${location.origin}/invitation#the-secret`;

describe('The members of a household', () => {
  let app: AppHarness;
  const writeText = vi.fn();

  const header = () => app.text(app.page.querySelector('pl-household-members'));
  const rows = (within: HTMLElement) =>
    Array.from(within.querySelectorAll<HTMLElement>('pl-member-list li'), (row) =>
      app.text(row).trim(),
    );

  async function start(members: object[], role = 'OWNER'): Promise<void> {
    await app.openHousehold(householdSpace(role));
    (await app.call(MEMBERS)).flush(members);
    await waitFor(() => expect(header()).toContain('Members'));
  }

  async function openInvitations(open: object[]): Promise<void> {
    app.click('Members and invitations');
    (await app.request('GET', INVITATIONS)).flush(open);
    (await app.call(MEMBERS)).flush([ANA]);
    await app.sheetShows('Create a link');
  }

  async function createLink(): Promise<void> {
    app.clickInSheet('Create a link');
    (await app.request('POST', INVITATIONS)).flush({ ...NEW, secret: 'the-secret' });
    (await app.request('GET', INVITATIONS)).flush([NEW]);
    (await app.call(MEMBERS)).flush([ANA]);
    await app.sheetShows('Share it now.');
  }

  beforeEach(() => {
    app = new AppHarness();
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  });
  afterEach(() => app.cleanUp());

  it('are listed with the owner marked', async () => {
    await start([ANA, BRUNO]);

    await waitFor(() => expect(header()).toContain('Bruno'));
    expect(rows(app.page)).toHaveLength(2);
    expect(rows(app.page)[0]).toMatch(/Ana.*You.*Owner/);
    expect(rows(app.page)[1]).not.toContain('Owner');
  });

  it('can see each other but not the invitations', async () => {
    await start(
      [
        { ...BRUNO, role: 'OWNER' },
        { ...ANA, role: 'MEMBER' },
      ],
      'MEMBER',
    );
    await waitFor(() => expect(header()).toContain('Bruno'));

    app.click('Members');

    await app.sheetShows('Bruno');
    expect(app.text(app.sheet())).not.toContain('Invite someone');
    app.http.expectNone(INVITATIONS);
    expect(app.text()).not.toContain('Invite someone');
  });

  it('are invited from the empty screen while the owner is alone', async () => {
    await start([ANA]);
    await app.answerHousehold();
    await app.shows('Invite someone');

    app.click('Invite someone');

    await app.sheetShows('Create a link');
  });

  it('are invited with a link that the owner copies', async () => {
    await start([ANA]);
    await openInvitations([]);
    await createLink();

    expect(app.sheet()!.querySelector<HTMLInputElement>('input[readonly]')!.value).toBe(LINK);
    app.clickInSheet('Copy the link');

    await app.toasts('Link copied');
    expect(writeText).toHaveBeenCalledWith(LINK);
  });

  it('are told how to copy the link when the browser refuses', async () => {
    writeText.mockRejectedValue(new DOMException('', 'NotAllowedError'));
    await start([ANA]);
    await openInvitations([]);
    await createLink();

    app.clickInSheet('Copy the link');

    await app.toasts('We could not share the link. Select it and copy it.');
  });

  it('keep an invitation until the owner confirms that it is cancelled', async () => {
    await start([ANA]);
    await openInvitations([OLD]);
    await app.sheetShows('Links not used yet');

    app.click('Cancel', app.sheet()!.querySelector<HTMLElement>('ul[aria-label^="Links"]')!);
    await app.sheetShows('Cancel this link?');
    app.http.expectNone({ method: 'DELETE' });
    app.clickInSheet('Cancel the link');

    (await app.request('DELETE', `${INVITATIONS}/old`)).flush(null, {
      status: 204,
      statusText: 'No Content',
    });
    (await app.request('GET', INVITATIONS)).flush([]);
    await waitFor(() => expect(app.text(app.sheet())).not.toContain('Links not used yet'));
  });

  it('are loaded again when an invitation was used before it could be cancelled', async () => {
    await start([ANA]);
    await openInvitations([OLD]);
    await app.sheetShows('Links not used yet');
    app.click('Cancel', app.sheet()!.querySelector<HTMLElement>('ul[aria-label^="Links"]')!);
    await app.sheetShows('Cancel this link?');
    app.clickInSheet('Cancel the link');

    (await app.request('DELETE', `${INVITATIONS}/old`)).flush(
      { code: 'identity.invitation.used' },
      { status: 410, statusText: 'Gone' },
    );
    (await app.request('GET', INVITATIONS)).flush([]);
    (await app.call(MEMBERS)).flush([ANA, BRUNO]);

    await app.sheetShows('This invitation was already used.');
    await waitFor(() => expect(rows(app.sheet()!)).toHaveLength(2));
  });

  it('say when they could not be loaded', async () => {
    await start([ANA]);
    app.click('Members and invitations');
    (await app.request('GET', INVITATIONS)).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not load the links.');

    app.clickInSheet('Create a link');
    (await app.request('POST', INVITATIONS)).flush(null, UNAVAILABLE);

    await app.sheetShows('We could not save it.');
  });

  it('are not mistaken for the user alone when they could not be loaded', async () => {
    await app.openHousehold(householdSpace('OWNER'));
    (await app.call(MEMBERS)).flush(null, UNAVAILABLE);

    await waitFor(() => expect(header()).toContain('We could not load the members.'));
    app.click('Try again');
    (await app.call(MEMBERS)).flush([ANA, BRUNO]);

    await waitFor(() => expect(header()).toContain('Bruno'));
    expect(header()).not.toContain('We could not load the members.');
  });

  it('are loaded again when the user comes back to the app', async () => {
    await start([ANA]);

    // Opening the household loads them again too.
    (await app.call(MEMBERS)).flush([ANA]);
    await waitFor(() => expect(app.http.match(MEMBERS)).toEqual([]));

    document.dispatchEvent(new Event('visibilitychange'));

    (await app.call(MEMBERS)).flush([ANA, BRUNO]);
    await waitFor(() => expect(header()).toContain('Bruno'));
  });

  it('keep the keyboard focus on an invitation that is not cancelled after all', async () => {
    await start([ANA]);
    await openInvitations([OLD]);
    await app.sheetShows('Links not used yet');
    const cancel = () =>
      app.sheet()!.querySelector<HTMLElement>('[aria-label^="Cancel the link created"]');
    cancel()!.click();
    await app.sheetShows('Cancel this link?');

    app.clickInSheet('Keep it');

    await waitFor(() => expect(cancel()).not.toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(cancel()));
  });

  it('are shown in Portuguese too', async () => {
    await start([ANA]);
    await app.chooseLanguage('pt');
    await app.shows('Responsável');
    await app.answerHousehold();
    await app.shows('Convidar alguém');
    app.click('Convidar alguém');
    await app.sheetShows('Criar link');
  });
});
