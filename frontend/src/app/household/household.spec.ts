import { AppHarness, ME, UNAVAILABLE } from '../../testing/app-harness';

const HOUSEHOLD = {
  id: 'household-id',
  type: 'HOUSEHOLD',
  role: 'OWNER',
  defaultCurrency: 'EUR',
  name: 'Home',
  displayName: 'Ana Test',
};
const DONE = { status: 204, statusText: 'No Content' };

describe('The household', () => {
  let app: AppHarness;

  const creation = () => app.call('/api/households');
  const pressed = () =>
    app.text(app.page.querySelector('pl-section-switch [aria-pressed="true"]')).trim();
  const row = (label: string) =>
    Array.from(app.sheet()!.querySelectorAll<HTMLElement>('.row')).find((each) =>
      app.text(each).includes(label),
    )!;
  const change = (path: string) =>
    vi.waitFor(() =>
      app.http.expectOne({ method: 'PUT', url: `/api/spaces/household-id/${path}` }),
    );

  async function start(household?: object): Promise<void> {
    app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await app.start();
    const spaces = household ? [...ME.spaces, { ...HOUSEHOLD, ...household }] : ME.spaces;
    (await app.call('/api/me')).flush({ ...ME, spaces });
    await app.shows('Personal');
    app.click('Household');
    await vi.waitFor(() => expect(pressed()).toBe('Household'));
  }

  async function openForm(): Promise<void> {
    app.click('Create a household');
    await app.sheetShows('Name of the household');
  }

  async function openSettings(): Promise<void> {
    app.click('Settings');
    await app.sheetShows('Your name');
    // The sheet takes the focus once it is open, which could take it from the next step.
    await vi.waitFor(() => expect(app.sheet()!.contains(document.activeElement)).toBe(true));
  }

  beforeEach(() => (app = new AppHarness()));
  afterEach(() => app.cleanUp());

  it('invites a user without one to create it', async () => {
    await start();

    await app.shows('Share the expenses of your home');
    expect(app.page.querySelector('pl-summary')).toBeNull();
    app.click('Personal');
    await vi.waitFor(() => expect(app.page.querySelector('pl-summary')).not.toBeNull());
  });

  it.each([
    ['without a household', undefined],
    ['with one', {}],
  ])('has a title for screen readers %s', async (_, household) => {
    await start(household);

    const titles = Array.from(app.page.querySelectorAll('h1'), (title) => app.text(title).trim());
    expect(titles).toEqual(['Household']);
  });

  it('is created with the suggested names, and then shown', async () => {
    await start();
    await openForm();
    expect(app.field('Name of the household').value).toBe('Home');
    expect(app.field('Your name').value).toBe('Ana Test');

    app.clickInSheet('Create a household');

    const call = await creation();
    expect(call.request.body).toEqual({ name: 'Home', displayName: 'Ana Test' });
    call.flush(HOUSEHOLD);
    await app.toasts('Household created');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());
    await app.answerHousehold();
    await app.shows('Nothing here yet.');
    expect(app.text(app.page.querySelector('pl-household-members'))).toContain('Ana Test');
  });

  it('is suggested and shown in Portuguese too', async () => {
    await start();
    await app.chooseLanguage('pt');
    await app.shows('Partilhe as despesas da casa');
    app.click('Criar casa');
    await app.sheetShows('Nome da casa');
    expect(app.field('Nome da casa').value).toBe('Casa');

    app.clickInSheet('Criar casa');

    (await creation()).flush({ ...HOUSEHOLD, name: 'Casa' });
    await app.answerHousehold();
    await app.shows('Ainda não há registos.');
    expect(app.text(app.page.querySelector('pl-household-members'))).toContain('Eu');
  });

  it('gets the keyboard focus once it is created', async () => {
    await start();
    await openForm();
    app.clickInSheet('Create a household');

    (await creation()).flush(HOUSEHOLD);

    await vi.waitFor(() => expect(app.sheet()).toBeNull());
    await app.answerHousehold();
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent?.trim()).toBe('Nothing here yet.'),
    );
  });

  it('needs a name for the user when the sign-in has none', async () => {
    app.oidc.claims = {};
    await start();
    await openForm();
    const button = app.sheet()!.querySelector<HTMLButtonElement>('[type="submit"]')!;
    expect(button.disabled).toBe(true);

    app.type('Your name', ' Ana ');

    await vi.waitFor(() => expect(button.disabled).toBe(false));
    button.click();
    expect((await creation()).request.body).toEqual({ name: 'Home', displayName: 'Ana' });
  });

  it('is created once when the button is tapped twice', async () => {
    await start();
    await openForm();

    app.clickInSheet('Create a household');
    app.clickInSheet('Create a household');

    await creation();
    expect(app.http.match('/api/households')).toEqual([]);
  });

  it('keeps the form open when creating it fails', async () => {
    await start();
    await openForm();
    app.type('Name of the household', 'Beach house');
    app.clickInSheet('Create a household');

    (await creation()).flush(null, UNAVAILABLE);

    await app.sheetShows('We could not save it.');
    expect(app.field('Name of the household').value).toBe('Beach house');
    app.clickInSheet('Create a household');
    (await creation()).flush({ ...HOUSEHOLD, name: 'Beach house' });
    await app.answerHousehold();
    await app.shows('Nothing here yet.');
  });

  it('can be renamed by its owner in the settings', async () => {
    await start({});
    await openSettings();
    row('Name of the household').click();
    await vi.waitFor(() => expect(app.field('Name of the household')).not.toBeNull());
    app.type('Name of the household', ' Beach house ');
    app.clickInSheet('Save');

    const call = await change('name');
    expect(call.request.body).toEqual({ name: 'Beach house' });
    call.flush(null, DONE);
    await app.sheetShows('Beach house');
    await vi.waitFor(() => expect(document.activeElement).toBe(row('Name of the household')));
  });

  it('keeps a name being typed when an earlier change is saved late', async () => {
    await start({});
    await openSettings();
    const edit = async (name: string) => {
      row('Your name').click();
      await vi.waitFor(() => expect(app.field('Your name')).not.toBeNull());
      app.type('Your name', name);
    };
    await edit('Aninhas');
    app.clickInSheet('Save');
    const call = await change('display-name');
    app.clickInSheet('Back');
    await app.sheetShows('Default currency');
    await edit('Ana T.');

    call.flush(null, DONE);

    await app.shows('Aninhas');
    expect(app.field('Your name').value).toBe('Ana T.');
  });

  it('shows what is wrong with a name', async () => {
    await start({});
    await openSettings();
    row('Name of the household').click();
    await vi.waitFor(() => expect(app.field('Name of the household')).not.toBeNull());
    app.clickInSheet('Save');

    (await change('name')).flush(
      { code: 'identity.household.name_too_long' },
      { status: 400, statusText: 'Bad Request' },
    );

    await app.sheetShows('The name can have up to 50 characters.');
  });

  it('shows the new display name to the members', async () => {
    await start({});
    await openSettings();
    row('Your name').click();
    await vi.waitFor(() => expect(app.field('Your name')).not.toBeNull());
    app.type('Your name', 'Aninhas');
    app.clickInSheet('Save');

    const call = await change('display-name');
    expect(call.request.body).toEqual({ displayName: 'Aninhas' });
    call.flush(null, DONE);
    await app.shows('Aninhas');
  });

  it('has its own default currency', async () => {
    await start({ defaultCurrency: 'GBP' });
    await openSettings();
    expect(app.text(row('Euro'))).toContain('Default currency');

    row('British Pound').click();
    await app.sheetShows('Swiss Franc');
    Array.from(app.sheet()!.querySelectorAll<HTMLElement>('pl-currency-list [aria-pressed]'))
      .find((each) => app.text(each).includes('CHF'))!
      .click();

    const call = await change('default-currency');
    expect(call.request.body).toEqual({ currency: 'CHF' });
    call.flush(null, DONE);
    await vi.waitFor(() => expect(row('Swiss Franc')).toBeDefined());
    expect(row('Euro')).toBeDefined();
  });

  it('lets a member who is not the owner change only their own name', async () => {
    await start({ role: 'MEMBER' });
    await openSettings();

    expect(row('Name of the household').tagName).toBe('DIV');
    expect(row('Your name').tagName).toBe('BUTTON');
  });
});
