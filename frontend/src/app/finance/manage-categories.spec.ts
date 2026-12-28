import { AppHarness, UNAVAILABLE } from '../../testing/app-harness';

const URL = '/api/spaces/space-id/categories';
const starter = (id: string, kind: string, starterKey: string, icon: string, colour: string) => ({
  id,
  kind,
  starterKey,
  name: null,
  icon,
  colour,
  archived: false,
});
const GROCERIES = starter('c1', 'EXPENSE', 'GROCERIES', 'CART', 'AQUA');
const OTHER = starter('c2', 'EXPENSE', 'OTHER', 'DOTS', 'GREY');
const SALARY = starter('c3', 'INCOME', 'SALARY', 'CASH', 'GREEN');
const PETS = { ...GROCERIES, id: 'c4', starterKey: null, name: 'Pets', icon: 'PAW', colour: 'RED' };

describe('Managing categories', () => {
  let app: AppHarness;

  const names = (section: number) =>
    Array.from(app.sheet()!.querySelectorAll('section')[section].querySelectorAll('li'), (item) =>
      item.textContent?.trim(),
    );
  const pick = (label: string) => app.field(label).click();
  const checked = () =>
    Array.from(app.sheet()!.querySelectorAll<HTMLInputElement>('input:checked'), (radio) =>
      radio.getAttribute('aria-label'),
    );
  const button = (label: string) =>
    Array.from(app.sheet()!.querySelectorAll('button')).find(
      (each) => each.textContent?.trim() === label,
    );
  const focused = () => document.activeElement?.textContent?.trim();

  async function openCategories(...categories: object[]): Promise<void> {
    app.click('Categories');
    (await app.call(URL)).flush(categories);
    await app.sheetShows('Expenses');
    // The sheet takes the focus once it is open, which could take it from the next step.
    await vi.waitFor(() => expect(app.sheet()!.contains(document.activeElement)).toBe(true));
  }

  async function edit(name: string): Promise<void> {
    app.clickInSheet(name);
    await app.sheetShows('Edit category');
  }

  beforeEach(async () => {
    app = new AppHarness();
    await app.startSignedIn();
  });

  afterEach(() => app.cleanUp());

  it('creates a category with a name, icon and colour', async () => {
    await openCategories(GROCERIES, OTHER, SALARY);
    app.clickInSheet('New expense category');
    await app.sheetShows('New category');
    await vi.waitFor(() => expect(focused()).toBe('New category'));
    expect(button('Save')!.disabled).toBe(true);

    app.type('Name', ' Pets ');
    pick('Red');
    pick('Paw');
    await vi.waitFor(() => expect(button('Save')!.disabled).toBe(false));
    app.clickInSheet('Save');
    app.clickInSheet('Save');

    const call = await app.call(URL);
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual({
      saveId: expect.any(String),
      kind: 'EXPENSE',
      name: 'Pets',
      icon: 'PAW',
      colour: 'RED',
    });
    call.flush(PETS);
    await app.sheetShows('Expenses');
    expect(names(0)).toEqual(['Groceries', 'Pets', 'Other', 'New']);
    expect(names(1)).toEqual(['Salary', 'New']);
    await vi.waitFor(() => expect(focused()).toBe('Pets'));
  });

  it('creates an income category from the incomes', async () => {
    await openCategories(SALARY);
    app.clickInSheet('New income category');
    await app.sheetShows('New category');
    app.type('Name', 'Rent');
    await vi.waitFor(() => expect(button('Save')!.disabled).toBe(false));
    app.clickInSheet('Save');

    expect((await app.call(URL)).request.body).toMatchObject({ kind: 'INCOME', name: 'Rent' });
  });

  it('sorts the icons into groups, each icon with a name', async () => {
    await openCategories(GROCERIES);
    app.clickInSheet('New expense category');
    await app.sheetShows('Food and drink');

    const groups = Array.from(app.sheet()!.querySelectorAll('fieldset fieldset'));
    expect(groups.map((group) => group.querySelector('legend')!.textContent)).toEqual([
      'Food and drink',
      'Home',
      'Transport and travel',
      'Health and sport',
      'Leisure',
      'Shopping and personal',
      'Family and pets',
      'Money and work',
      'Other',
    ]);
    const labels = groups.flatMap((group) =>
      Array.from(group.querySelectorAll('input'), (icon) => icon.getAttribute('aria-label')),
    );
    expect(new Set(labels).size).toBe(65);
    expect(labels.filter((label) => label!.startsWith('categories.'))).toEqual([]);

    app.type('Name', 'Tobacco');
    pick('Cigarette');
    await vi.waitFor(() => expect(button('Save')!.disabled).toBe(false));
    app.clickInSheet('Save');

    expect((await app.call(URL)).request.body).toMatchObject({ icon: 'CIGARETTE' });
  });

  it('changes the colour of a starter category without giving it a name', async () => {
    await openCategories(GROCERIES);
    await edit('Groceries');
    expect(checked()).toEqual(['Aqua', 'Shopping cart']);
    expect(app.field('Name').value).toBe('');
    expect(app.field('Name').getAttribute('placeholder')).toBe('Groceries');

    pick('Blue');
    app.clickInSheet('Save');

    const call = await app.call(`${URL}/c1`);
    expect(call.request.method).toBe('PUT');
    expect(call.request.body).toEqual({ name: null, icon: 'CART', colour: 'BLUE' });
    call.flush({ ...GROCERIES, colour: 'BLUE' });
    await app.sheetShows('Expenses');
    await app.chooseLanguage('pt');
    await app.sheetShows('Supermercado');
  });

  it('shows the new name of a starter category in every language', async () => {
    await openCategories(GROCERIES);
    await edit('Groceries');
    app.type('Name', 'Food');
    app.clickInSheet('Save');
    (await app.call(`${URL}/c1`)).flush({ ...GROCERIES, name: 'Food' });
    await app.sheetShows('Food');

    await app.chooseLanguage('pt');

    await app.sheetShows('Despesas');
    expect(names(0)[0]).toBe('Food');
  });

  it('restores the original name of a starter category when its name is cleared', async () => {
    await openCategories({ ...GROCERIES, name: 'Food' });
    await edit('Food');
    expect(app.field('Name').value).toBe('Food');

    app.type('Name', '');
    app.clickInSheet('Save');

    const call = await app.call(`${URL}/c1`);
    expect(call.request.body).toMatchObject({ name: null });
    call.flush(GROCERIES);
    await app.sheetShows('Groceries');
  });

  it('needs a name for a category of my own', async () => {
    await openCategories(PETS);
    await edit('Pets');

    app.type('Name', '  ');

    await vi.waitFor(() => expect(button('Save')!.disabled).toBe(true));
  });

  it('removes a category only after a confirmation', async () => {
    await openCategories(GROCERIES, PETS);
    await edit('Pets');
    app.clickInSheet('Remove');
    await app.sheetShows('Entries that use it keep it.');
    app.clickInSheet('Cancel');
    await vi.waitFor(() => expect(app.text(app.sheet())).not.toContain('Entries that use it'));
    await vi.waitFor(() => expect(focused()).toBe('Remove'));
    app.http.expectNone(`${URL}/c4`);

    app.clickInSheet('Remove');
    await app.sheetShows('Entries that use it keep it.');
    app.clickInSheet('Yes, remove');
    app.clickInSheet('Yes, remove');

    const call = await app.call(`${URL}/c4`);
    expect(call.request.method).toBe('DELETE');
    call.flush(null, { status: 204, statusText: 'No Content' });
    await app.sheetShows('Expenses');
    expect(names(0)).toEqual(['Groceries', 'New']);
  });

  it('does not offer to remove Other', async () => {
    await openCategories(OTHER);

    await edit('Other');

    expect(button('Remove')).toBeUndefined();
  });

  it('keeps the editor and says why when saving fails', async () => {
    await openCategories(GROCERIES);
    await edit('Groceries');
    app.type('Name', 'Food');
    app.clickInSheet('Save');
    (await app.call(`${URL}/c1`)).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not save it.');
    expect(app.field('Name').value).toBe('Food');

    app.clickInSheet('Save');
    (await app.call(`${URL}/c1`)).flush(
      { code: 'finance.category.name_too_long' },
      { status: 400, statusText: 'Bad Request' },
    );

    await app.sheetShows('The name can have up to 30 characters.');
  });

  it('goes back without saving, to where the user was', async () => {
    await openCategories(GROCERIES);
    await edit('Groceries');
    app.type('Name', 'Food');

    app.clickInSheet('Back');

    await app.sheetShows('Expenses');
    expect(names(0)).toEqual(['Groceries', 'New']);
    await vi.waitFor(() => expect(focused()).toBe('Groceries'));
  });

  it('sends the same save ID when trying again, and a new one for the next category', async () => {
    await openCategories(GROCERIES);
    const create = async () => {
      app.clickInSheet('New expense category');
      await app.sheetShows('New category');
      app.type('Name', 'Pets');
    };
    const save = async () => {
      await vi.waitFor(() => expect(button('Save')!.disabled).toBe(false));
      app.clickInSheet('Save');
      return app.call(URL);
    };
    await create();
    const lost = await save();
    lost.error(new ProgressEvent('error'));
    await app.sheetShows('We could not save it.');

    const retried = await save();
    expect(retried.request.body).toEqual(lost.request.body);
    retried.flush(PETS);
    await app.sheetShows('Expenses');

    await create();
    expect((await save()).request.body.saveId).not.toBe(lost.request.body.saveId);
  });

  it('says so when saving fails after the sheet was closed', async () => {
    await openCategories(GROCERIES);
    await edit('Groceries');
    app.clickInSheet('Save');
    const call = await app.call(`${URL}/c1`);
    app.clickInSheet('Close');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());

    call.flush(null, UNAVAILABLE);

    await app.toasts('We could not save it. Check your connection and try again.');
  });

  it('keeps a removed category on old entries but not for new ones', async () => {
    (await app.call(URL)).flush([GROCERIES, { ...PETS, archived: true }]);
    (await vi.waitFor(() => app.http.expectOne(({ url }) => url.endsWith('/entries')))).flush({
      entries: [
        {
          id: 'e1',
          kind: 'EXPENSE',
          amount: '5.00',
          currency: 'EUR',
          date: '2026-12-10',
          categoryId: 'c4',
          counterparty: null,
          description: null,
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
    await app.shows('Pets');

    app.click('Expense');

    await app.sheetShows('Groceries');
    expect(app.text(app.sheet())).not.toContain('Pets');
  });
});
