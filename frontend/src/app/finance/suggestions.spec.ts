import { AppHarness, UNAVAILABLE } from '../../testing/app-harness';

const category = (id: string, kind: string, starterKey: string, archived = false) => ({
  id,
  kind,
  starterKey,
  icon: 'DOTS',
  colour: 'GREY',
  archived,
});
const CATEGORIES = [
  category('groceries', 'EXPENSE', 'GROCERIES'),
  category('eating-out', 'EXPENSE', 'EATING_OUT'),
  category('transport', 'EXPENSE', 'TRANSPORT'),
  category('health', 'EXPENSE', 'HEALTH'),
  category('leisure', 'EXPENSE', 'LEISURE', true),
  category('salary', 'INCOME', 'SALARY'),
  category('gifts', 'INCOME', 'GIFTS'),
];
const KNOWN = [
  { kind: 'EXPENSE', name: 'Café Central', categoryId: 'health' },
  { kind: 'EXPENSE', name: 'cafe central', categoryId: 'transport' },
  { kind: 'EXPENSE', name: 'Lidl', categoryId: 'leisure' },
  { kind: 'EXPENSE', name: 'Casa da Marta', categoryId: 'eating-out' },
  { kind: 'INCOME', name: 'Marta', categoryId: 'gifts' },
];
const ENTRIES = '/api/spaces/space-id/entries';
const COUNTERPARTIES = '/api/spaces/space-id/counterparties';

describe('Category suggestions', () => {
  let app: AppHarness;

  const input = () => app.sheet()!.querySelector<HTMLInputElement>('[role="combobox"]')!;
  const typeName = (text: string) => {
    input().focus();
    input().value = text;
    input().dispatchEvent(new Event('input'));
  };
  const press = (key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    input().dispatchEvent(event);
    return event;
  };
  const names = () =>
    Array.from(app.sheet()!.querySelectorAll('[role="option"]'), (option) =>
      app.text(option as HTMLElement).trim(),
    );
  const chosen = () =>
    app.text(app.sheet()!.querySelector('pl-category-picker [aria-pressed="true"]')).trim();
  const chooses = (expected: string) => vi.waitFor(() => expect(chosen()).toBe(expected));
  const announced = () => app.text(app.sheet()!.querySelector('[role="status"]')).trim();

  async function openForm(button = 'Expense'): Promise<void> {
    await app.startSignedIn();
    (await app.call('/api/spaces/space-id/categories')).flush(CATEGORIES);
    (await app.call(`${ENTRIES}?period=2026-12`)).flush({
      entries: [],
      transfers: [],
      shares: [],
      nextCursor: null,
    });
    app.click(button);
    await app.sheetShows(button === 'Expense' ? 'Groceries' : 'Salary');
  }

  async function openFormWithHistory(button = 'Expense'): Promise<void> {
    await openForm(button);
    (await app.call(COUNTERPARTIES)).flush(KNOWN);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 12) });
    app = new AppHarness();
  });

  afterEach(() => {
    app.cleanUp();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('suggests the latest category used with the same name', async () => {
    await openFormWithHistory();

    typeName('  CAFE   céntral ');

    await chooses('Health Suggested');
    expect(announced()).toBe('Suggested category: Health');
  });

  it.each([
    ['Uber', 'Transport'],
    ['Uber Eats Lisboa', 'Eating out'],
    ["McDonald's", 'Eating out'],
    ['FARMÁCIA do Bairro', 'Health'],
  ])('knows common shops: %s', async (name, expected) => {
    await openFormWithHistory();

    typeName(name);

    await chooses(`${expected} Suggested`);
  });

  it('updates and removes the suggestion while the name changes', async () => {
    await openFormWithHistory();

    typeName('Uber');
    await chooses('Transport Suggested');
    typeName('Ubers');

    await chooses('');
    expect(announced()).toBe('');
  });

  it('skips an archived category, from history and from the built-in list', async () => {
    await openFormWithHistory();

    typeName('Lidl');
    await chooses('Groceries Suggested');
    typeName('Netflix');

    await chooses('');
  });

  it('never replaces a category the user picked', async () => {
    await openFormWithHistory();
    app.clickInSheet('Groceries');

    typeName('Uber');

    await vi.waitFor(() => expect(input().value).toBe('Uber'));
    await chooses('Groceries');
    expect(announced()).toBe('');
  });

  it('lets the user pick another category than the suggested one', async () => {
    await openFormWithHistory();
    typeName('Uber');
    await chooses('Transport Suggested');

    app.clickInSheet('Groceries');

    await chooses('Groceries');
  });

  it('keeps a suggestion that the user confirmed', async () => {
    await openFormWithHistory();
    typeName('Uber');
    await chooses('Transport Suggested');

    app.clickInSheet('Transport Suggested');
    await chooses('Transport');
    typeName('Uber Eats');

    await vi.waitFor(() => expect(input().value).toBe('Uber Eats'));
    await chooses('Transport');
  });

  it('suggests again for the other kind', async () => {
    await openFormWithHistory();
    app.clickInSheet('Groceries');
    typeName('Marta');

    app.clickInSheet('Income');

    await chooses('Gifts Suggested');
  });

  it('brings the suggested category into view', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    await openFormWithHistory();

    typeName('Uber');

    await vi.waitFor(() => expect(scroll).toHaveBeenCalled());
    expect(app.text(scroll.mock.contexts[0] as HTMLElement)).toContain('Transport');
  });

  it('offers the names used before for this kind, each once', async () => {
    await openFormWithHistory();

    typeName('ca');
    await vi.waitFor(() => expect(names()).toEqual(['Café Central', 'Casa da Marta']));
    typeName('marta');
    await vi.waitFor(() => expect(names()).toEqual(['Casa da Marta']));

    app.clickInSheet('Income');
    typeName('marta');
    await vi.waitFor(() => expect(names()).toEqual([]));
  });

  it('fills in a name that is tapped', async () => {
    await openFormWithHistory();
    typeName('ca');
    await vi.waitFor(() => expect(names()).toHaveLength(2));

    app.sheet()!.querySelector<HTMLElement>('[role="option"]')!.click();

    await vi.waitFor(() => expect(input().value).toBe('Café Central'));
    await chooses('Health Suggested');
    expect(names()).toEqual([]);
  });

  it('can be used with the keyboard without saving or closing the form', async () => {
    await openFormWithHistory();
    app.clickInSheet('Groceries');
    app.type('Amount', '5');
    typeName('ca');
    await vi.waitFor(() => expect(names()).toHaveLength(2));

    press('ArrowDown');
    press('ArrowDown');
    await vi.waitFor(() => {
      const active = document.getElementById(input().getAttribute('aria-activedescendant')!);
      expect(app.text(active).trim()).toBe('Casa da Marta');
    });
    expect(press('Enter').defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(input().value).toBe('Casa da Marta'));

    typeName('ca');
    await vi.waitFor(() => expect(names()).toHaveLength(2));
    press('Escape');
    await vi.waitFor(() => expect(names()).toEqual([]));
    expect(app.sheet()).not.toBeNull();
    app.http.expectNone({ method: 'POST', url: ENTRIES });
  });

  it('sends nothing while typing', async () => {
    await openFormWithHistory();
    app.http.match(() => true);

    for (const text of ['U', 'Ub', 'Uber', 'Uber Eats']) typeName(text);
    await chooses('Eating out Suggested');

    expect(app.http.match(() => true)).toEqual([]);
  });

  it('works from the built-in list when the names cannot be loaded', async () => {
    await openForm();
    (await app.call(COUNTERPARTIES)).flush(null, UNAVAILABLE);

    typeName('Lidl');

    await chooses('Groceries Suggested');
    expect(app.sheet()!.querySelector('[role="alert"]')).toBeNull();
  });

  it('saves the suggested category and learns from the new entry', async () => {
    await openFormWithHistory();
    app.type('Amount', '5');
    typeName('Uber');
    await chooses('Transport Suggested');

    app.sheet()!.querySelector<HTMLElement>('button[type="submit"]')!.click();

    const save = await vi.waitFor(() => app.http.expectOne({ method: 'POST', url: ENTRIES }));
    expect(save.request.body).toMatchObject({ counterparty: 'Uber', categoryId: 'transport' });
    save.flush({ ...save.request.body, id: 'e1' });
    await app.call(COUNTERPARTIES);
  });

  it('keeps the suggestion when saving fails and the names cannot be loaded again', async () => {
    await openFormWithHistory();
    typeName('Café Central');
    await chooses('Health Suggested');
    app.type('Amount', '10');
    const save = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    await vi.waitFor(() => expect(save().disabled).toBe(false));
    save().click();

    (await vi.waitFor(() => app.http.expectOne({ method: 'POST', url: ENTRIES }))).flush(
      null,
      UNAVAILABLE,
    );
    await app.sheetShows('We could not save it.');
    const again = await app.call(COUNTERPARTIES);
    expect(chosen()).toBe('Health Suggested');
    again.flush(null, UNAVAILABLE);
    // Its answer arrives after the one above, so the names have failed by then.
    (await app.call(`${ENTRIES}?period=2026-12`)).flush(null, UNAVAILABLE);
    await app.shows('Try again');

    expect(chosen()).toBe('Health Suggested');
    expect(save().disabled).toBe(false);
  });
});
