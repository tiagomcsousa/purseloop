import { TestBed } from '@angular/core/testing';
import { AppHarness, ME, UNAVAILABLE } from '../../testing/app-harness';

const LINK = '/invitation#the-secret';
const HOUSEHOLD = {
  id: 'household-id',
  type: 'HOUSEHOLD',
  role: 'MEMBER',
  defaultCurrency: 'EUR',
  name: 'Home',
  displayName: 'Ana Test',
};
const MEMBERS = [
  { userId: 'bruno-id', displayName: 'Bruno', role: 'OWNER' },
  { userId: 'user-id', displayName: 'Ana Test', role: 'MEMBER' },
];
const refusal = (code: string, status: number): [object, object] => [
  { code: `identity.invitation.${code}` },
  { status, statusText: 'Refused' },
];

describe('An invitation', () => {
  let app: AppHarness;

  const preview = () => app.call('/api/invitations/preview');
  const joining = () => app.call('/api/invitations/join');
  const nameField = () => app.page.querySelector<HTMLInputElement>('[aria-label="Your name"]')!;

  async function open(link = LINK): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start(link);
    (await app.call('/api/me')).flush(ME);
  }

  async function openAndSee(): Promise<void> {
    await open();
    (await preview()).flush({ householdName: 'Home' });
    await app.shows('Join “Home”');
  }

  beforeEach(() => (app = new AppHarness()));
  afterEach(() => app.cleanUp());

  it('says which household it is and what joining means, before anything changes', async () => {
    await open();

    const call = await preview();
    expect(call.request.body).toEqual({ secret: 'the-secret' });
    call.flush({ householdName: 'Home' });

    await app.shows('Join “Home”');
    expect(app.text()).toContain(
      'You will see all its expenses, also those from before you joined.',
    );
    expect(app.text()).toContain('The other members will see your name.');
    expect(nameField().value).toBe('Ana Test');
    app.http.expectNone('/api/invitations/join');
  });

  it('does not stay in the address bar', async () => {
    await open();
    await preview();

    expect(app.address()).toBe('/invitation');
  });

  it('is accepted with the confirmed name, and leads to the household', async () => {
    await openAndSee();
    nameField().value = ' Aninhas ';
    nameField().dispatchEvent(new Event('input'));

    app.click('Join');
    app.click('Join');

    const call = await joining();
    expect(call.request.body).toEqual({ secret: 'the-secret', displayName: 'Aninhas' });
    call.flush({ ...HOUSEHOLD, displayName: 'Aninhas' });
    await app.toasts('You joined “Home”');
    (await app.call('/api/spaces/household-id/members')).flush(MEMBERS);
    await app.answerHousehold();
    await app.shows('There are no expenses yet.');
    expect(app.address()).toBe('/');
    expect(sessionStorage.length).toBe(0);
  });

  it('waits while the user signs in', async () => {
    await app.start(LINK);
    await app.shows('Sign in to see your invitation.');
    expect(app.address()).toBe('/welcome');
    app.cleanUp();
    TestBed.resetTestingModule();

    // The provider sends the browser back to the start page.
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start('/');
    (await app.call('/api/me')).flush(ME);

    expect((await preview()).request.body).toEqual({ secret: 'the-secret' });
    expect(app.address()).toBe('/invitation');
  });

  it('can be turned down', async () => {
    await openAndSee();

    app.click('Not now');

    await app.shows('Personal');
    expect(app.address()).toBe('/');
    expect(sessionStorage.length).toBe(0);
  });

  it.each([
    ['used', 410, 'This invitation was already used.', true],
    ['cancelled', 410, 'This invitation was cancelled.', true],
    ['expired', 410, 'This invitation has expired.', true],
    ['not_found', 404, 'We do not know this invitation.', true],
    ['other_household', 409, 'You are already in another household.', false],
  ])('says why it cannot be used: %s', async (code, status, message, needsNewLink) => {
    await open();

    (await preview()).flush(...refusal(code, status));

    await app.shows(message);
    expect(app.text().includes('Ask the owner of the household for a new link.')).toBe(
      needsNewLink,
    );
    app.click('Continue to Purseloop');
    await app.shows('Personal');
    expect(sessionStorage.length).toBe(0);
  });

  it('leads a member of the same household there', async () => {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start(LINK);
    (await app.call('/api/me')).flush({ ...ME, spaces: [...ME.spaces, HOUSEHOLD] });

    (await preview()).flush(...refusal('already_member', 409));

    await app.shows('You are already in this household.');
    app.click('Open the household');
    await app.answerHousehold();
    await app.shows('There are no expenses yet.');
  });

  it('leads to a household that was joined on another device', async () => {
    await open();
    (await preview()).flush(...refusal('already_member', 409));
    await app.shows('You are already in this household.');

    app.click('Open the household');

    (await app.call('/api/me')).flush({ ...ME, spaces: [...ME.spaces, HOUSEHOLD] });
    await app.answerHousehold();
    await app.shows('There are no expenses yet.');
  });

  it('says so when someone else was faster', async () => {
    await openAndSee();
    app.click('Join');

    (await joining()).flush(...refusal('used', 410));

    await app.shows('This invitation was already used.');
    expect(nameField()).toBeNull();
  });

  it('can be tried again when the connection fails', async () => {
    await open();
    (await preview()).flush(null, UNAVAILABLE);
    await app.shows('We could not load the invitation.');
    app.click('Try again');
    (await preview()).flush({ householdName: 'Home' });
    await app.shows('Join “Home”');

    app.click('Join');
    (await joining()).flush(null, UNAVAILABLE);

    await app.shows('We could not save it.');
    app.click('Join');
    (await joining()).flush(HOUSEHOLD);
    await app.answerHousehold();
    await app.shows('There are no expenses yet.');
  });

  it('is replaced when another link is opened in the same tab', async () => {
    await openAndSee();

    await app.openAddress('/invitation#another-secret');

    const call = await preview();
    expect(call.request.body).toEqual({ secret: 'another-secret' });
    expect(app.address()).toBe('/invitation');
  });

  it('leads to the start page when the link has no secret', async () => {
    await open('/invitation');

    await app.shows('Personal');
    expect(app.address()).toBe('/');
  });

  it('is shown in Portuguese too', async () => {
    await open();
    await app.chooseLanguage('pt');

    (await preview()).flush({ householdName: 'Casa' });

    await app.shows('Entrar em “Casa”');
  });
});
