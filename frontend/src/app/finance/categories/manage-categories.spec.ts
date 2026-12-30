import { AppHarness, UNAVAILABLE } from '../../../testing/app-harness';
import { householdSpace } from '../../../testing/household-data';
import { waitFor } from '../../../testing/wait-for';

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
    await waitFor(() => expect(focused()).toBe('New category'));
    expect(button('Save')!.disabled).toBe(true);

    app.type('Name', ' Pets ');
    pick('Red');
    pick('Paw');
    await waitFor(() => expect(button('Save')!.disabled).toBe(false));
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
    await waitFor(() => expect(focused()).toBe('Pets'));
  });

  it('creates an income category from the incomes', async () => {
    await openCategories(SALARY);
    app.clickInSheet('New income category');
    await app.sheetShows('New category');
    app.type('Name', 'Rent');
    await waitFor(() => expect(button('Save')!.disabled).toBe(false));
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
    await waitFor(() => expect(button('Save')!.disabled).toBe(false));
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

    await waitFor(() => expect(button('Save')!.disabled).toBe(true));
  });

  it('removes a category only after a confirmation', async () => {
    await openCategories(GROCERIES, PETS);
    await edit('Pets');
    app.clickInSheet('Remove');
    await app.sheetShows('Entries that use it keep it.');
    app.clickInSheet('Cancel');
    await waitFor(() => expect(app.text(app.sheet())).not.toContain('Entries that use it'));
    await waitFor(() => expect(focused()).toBe('Remove'));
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
    await waitFor(() => expect(focused()).toBe('Groceries'));
  });

  it('sends the same save ID when trying again, and a new one for the next category', async () => {
    await openCategories(GROCERIES);
    const create = async () => {
      app.clickInSheet('New expense category');
      await app.sheetShows('New category');
      app.type('Name', 'Pets');
    };
    const save = async () => {
      await waitFor(() => expect(button('Save')!.disabled).toBe(false));
      app.clickInSheet('Save');
      return app.request('POST', URL);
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

  describe('when an answer is lost', () => {
    const FOOD = { ...GROCERIES, name: 'Food' };

    async function save(): Promise<void> {
      await waitFor(() => expect(button('Save')!.disabled).toBe(false));
      app.clickInSheet('Save');
    }

    async function lose(method: string, url: string): Promise<void> {
      (await app.request(method, url)).error(new ProgressEvent('error'));
      await app.sheetShows('We could not save it.');
    }

    async function loseNewPets(): Promise<void> {
      app.clickInSheet('New expense category');
      await app.sheetShows('New category');
      app.type('Name', 'Pets');
      pick('Red');
      await save();
      await lose('POST', URL);
    }

    async function goBack(): Promise<void> {
      app.clickInSheet('Back');
      await app.sheetShows('Expenses');
    }

    it('shows a new category that was stored', async () => {
      await openCategories(GROCERIES, OTHER);
      await loseNewPets();

      (await app.request('GET', URL)).flush([GROCERIES, PETS, OTHER]);
      await goBack();

      expect(names(0)).toEqual(['Groceries', 'Pets', 'Other', 'New']);
    });

    it('shows a change that was stored', async () => {
      await openCategories(GROCERIES);
      await edit('Groceries');
      app.type('Name', 'Food');
      await save();
      await lose('PUT', `${URL}/c1`);

      (await app.request('GET', URL)).flush([FOOD]);
      await goBack();

      expect(names(0)).toEqual(['Food', 'New']);
    });

    it('leaves out a category that was removed', async () => {
      await openCategories(GROCERIES, OTHER);
      await edit('Groceries');
      app.clickInSheet('Remove');
      await app.sheetShows('Yes, remove');
      app.clickInSheet('Yes, remove');
      await lose('DELETE', `${URL}/c1`);

      (await app.request('GET', URL)).flush([{ ...GROCERIES, archived: true }, OTHER]);
      await goBack();

      expect(names(0)).toEqual(['Other', 'New']);
    });

    it('shows the category once when trying again works', async () => {
      await openCategories(GROCERIES, OTHER);
      await loseNewPets();
      (await app.request('GET', URL)).flush([GROCERIES, PETS, OTHER]);

      app.type('Name', 'Animals');
      await save();
      (await app.request('POST', URL)).flush({ ...PETS, name: 'Animals' });

      await app.sheetShows('Expenses');
      expect(names(0)).toEqual(['Groceries', 'Animals', 'Other', 'New']);
    });

    it('loads the categories when trying again works after they could not be loaded', async () => {
      await openCategories(GROCERIES, OTHER);
      await loseNewPets();
      (await app.request('GET', URL)).error(new ProgressEvent('error'));

      await save();
      (await app.request('POST', URL)).flush(PETS);
      (await app.request('GET', URL)).flush([GROCERIES, PETS, OTHER]);

      await app.sheetShows('Expenses');
      await waitFor(() => expect(names(0)).toEqual(['Groceries', 'Pets', 'Other', 'New']));
    });

    it('keeps the colours of the form while the categories load again', async () => {
      await openCategories(GROCERIES, OTHER);
      await loseNewPets();

      (await app.request('GET', URL)).flush([GROCERIES, PETS, OTHER]);
      await save();

      expect((await app.request('POST', URL)).request.body.colour).toBe('RED');
    });
  });

  it('keeps the chosen colour when the user comes back to the app', async () => {
    const url = '/api/spaces/household-id/categories';
    app.cleanUp();
    app = new AppHarness();
    await app.openHousehold(householdSpace('OWNER'));
    app.click('Categories');
    (await app.call(url)).flush([GROCERIES]);
    await app.sheetShows('Expenses');
    app.clickInSheet('New expense category');
    await app.sheetShows('New category');
    app.type('Name', 'Pets');
    pick('Red');

    document.dispatchEvent(new Event('visibilitychange'));
    (await app.request('GET', url)).flush([GROCERIES, { ...OTHER, colour: 'BLUE' }]);
    await waitFor(() => expect(button('Save')!.disabled).toBe(false));
    app.clickInSheet('Save');

    expect((await app.request('POST', url)).request.body.colour).toBe('RED');
  });

  it('says so when saving fails after the sheet was closed', async () => {
    await openCategories(GROCERIES);
    await edit('Groceries');
    app.clickInSheet('Save');
    const call = await app.call(`${URL}/c1`);
    app.clickInSheet('Close');
    await app.sheetCloses();

    call.flush(null, UNAVAILABLE);

    await app.toasts('We could not save it. Check your connection and try again.');
  });

  it('keeps a removed category on old entries but not for new ones', async () => {
    (await app.call(URL)).flush([GROCERIES, { ...PETS, archived: true }]);
    (await waitFor(() => app.http.expectOne(({ url }) => url.endsWith('/entries')))).flush({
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
