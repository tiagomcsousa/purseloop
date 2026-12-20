import { AppHarness, UNAVAILABLE } from '../../testing/app-harness';

const CATEGORIES = [
  { id: 'c1', kind: 'EXPENSE', starterKey: 'GROCERIES', icon: 'CART', colour: 'AQUA' },
  { id: 'c2', kind: 'EXPENSE', starterKey: 'OTHER', icon: 'DOTS', colour: 'GREY' },
  { id: 'c3', kind: 'INCOME', starterKey: 'SALARY', icon: 'CASH', colour: 'GREEN' },
];

describe('Categories', () => {
  let app: AppHarness;

  const categoriesCall = () => app.call('/api/spaces/space-id/categories');
  const lists = () =>
    Array.from(app.sheet()!.querySelectorAll('section')).map((section) => ({
      title: section.querySelector('h3')?.textContent?.trim(),
      names: Array.from(section.querySelectorAll('li'), (item) => item.textContent?.trim()),
    }));

  beforeEach(async () => {
    app = new AppHarness();
    await app.startSignedIn();
  });

  afterEach(() => app.cleanUp());

  it('shows the expense and income categories of the space', async () => {
    app.click('Categories');
    (await categoriesCall()).flush(CATEGORIES);

    await app.sheetShows('Groceries');
    expect(lists()).toEqual([
      { title: 'Expenses', names: ['Groceries', 'Other', 'New'] },
      { title: 'Incomes', names: ['Salary', 'New'] },
    ]);
  });

  it('names the starter categories in the language of the app', async () => {
    app.click('Settings');
    await app.sheetShows('Sign out');
    const select = app.sheet()!.querySelector('select')!;
    select.value = 'pt';
    select.dispatchEvent(new Event('change'));
    await app.shows('Pessoal');
    await app.sheetShows('Terminar sessão');
    app.clickInSheet('Fechar');
    await vi.waitFor(() => expect(app.sheet()).toBeNull());

    app.click('Categorias');
    (await categoriesCall()).flush(CATEGORIES);

    await app.sheetShows('Supermercado');
    await app.sheetShows('Ordenado');
  });

  it('says so when the categories cannot be loaded, and can try again', async () => {
    app.click('Categories');
    (await categoriesCall()).flush(null, UNAVAILABLE);
    await app.sheetShows('We could not load the categories.');

    app.clickInSheet('Try again');

    (await categoriesCall()).flush(CATEGORIES);
    await app.sheetShows('Groceries');
  });
});

it('offers the categories only once the space is known', async () => {
  const app = new AppHarness();
  app.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
  await app.start();
  const me = await app.call('/api/me');

  expect(app.text()).not.toContain('Categories');
  app.http.expectNone(({ url }) => url.startsWith('/api/spaces'));
  me.flush({ id: 'user-id', spaces: [{ id: 'space-id', type: 'PERSONAL', role: 'OWNER' }] });

  await app.shows('Categories');
});
