import { AppHarness, ME, meWith, UNAVAILABLE } from '../../testing/app-harness';
import { BRUNO, category, householdSpace, member } from '../../testing/household-data';
import { waitFor } from '../../testing/wait-for';

const ENTRIES = '/api/spaces/space-id/entries';
const CATEGORIES = '/api/spaces/space-id/categories';
const FAILED = 'We could not save it. Check your connection and try again.';

describe('Closing a form', () => {
  let app: AppHarness;

  const isOpen = () => !!app.sheet();
  const save = () => app.sheet()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  /** The sheet knows about a change a moment after it was typed. */
  const isGuarded = () =>
    waitFor(() => expect((app.sheet() as HTMLIonModalElement).canDismiss).not.toBe(true));
  const leaveBy = (role: string) => (app.sheet() as HTMLIonModalElement).dismiss(undefined, role);

  async function start(me: object = ME): Promise<void> {
    await app.signIn(me);
    (await app.call(CATEGORIES)).flush([category('food', 'GROCERIES')]);
    await app.shows('Personal');
  }

  async function addExpense(): Promise<void> {
    app.click('Expense');
    await app.sheetShows('Groceries');
  }

  async function sendExpense() {
    await addExpense();
    app.type('Amount', '12.50');
    app.clickInSheet('Groceries');
    await waitFor(() => expect(save().disabled).toBe(false));
    save().click();
    return app.request('POST', ENTRIES);
  }

  beforeEach(() => (app = new AppHarness()));
  afterEach(() => {
    vi.useRealTimers();
    app.cleanUp();
  });

  it('closes at once when nothing was entered', async () => {
    await start();
    await addExpense();
    app.click('Income', app.sheet());
    app.clickInSheet('Close');

    await app.sheetCloses();
    expect(app.question()).toBeNull();
  });

  it('asks before it discards an expense, and keeps it when the user goes on', async () => {
    await start();
    await addExpense();
    app.type('Amount', '12.50');
    app.clickInSheet('Close');

    await app.asks('Discard this expense?');
    await app.answerQuestion('Keep editing');
    expect(app.field('Amount').value).toBe('12.50');

    app.clickInSheet('Close');
    await app.asks('Discard this expense?');
    await app.answerQuestion('Discard');
    await app.sheetCloses();
  });

  it.each(['gesture', 'backdrop'])('asks after a %s', async (role) => {
    await start();
    await addExpense();
    app.type('Note', 'Lunch');

    await isGuarded();
    expect(await leaveBy(role)).toBe(false);
    await app.asks('Discard this expense?');
    expect(isOpen()).toBe(true);
    await app.answerQuestion('Discard');
    await app.sheetCloses();
  });

  it('asks when Escape is pressed', async () => {
    await start();
    await addExpense();
    app.type('Note', 'Lunch');
    await isGuarded();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    await app.asks('Discard this expense?');
    expect(isOpen()).toBe(true);
  });

  it('closes at once when a change was undone', async () => {
    await start();
    await addExpense();
    app.type('Note', 'Lunch');
    app.type('Note', '');
    app.clickInSheet('Close');

    await app.sheetCloses();
  });

  it('stays open while it saves, says so, and shows why it failed', async () => {
    await start();
    const call = await sendExpense();

    await app.sheetShows('Saving…');
    expect(save().disabled).toBe(false);
    save().click();
    app.clickInSheet('Close');
    expect(await leaveBy('gesture')).toBe(false);
    expect(app.question()).toBeNull();
    app.http.expectNone({ method: 'POST', url: ENTRIES });

    call.flush(null, UNAVAILABLE);
    await app.sheetShows(FAILED);
    expect(app.field('Amount').value).toBe('12.50');
    expect(app.text(save())).toContain('Add €12.50');
  });

  it('gives up after 20 seconds, and can try again with the same save ID', async () => {
    await start();
    // Only what the time limit uses.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const call = await sendExpense();
    vi.advanceTimersByTime(20_000);
    vi.useRealTimers();

    await app.sheetShows(FAILED);
    expect(call.cancelled).toBe(true);
    save().click();
    const again = await app.request('POST', ENTRIES);
    expect(again.request.body.saveId).toBe(call.request.body.saveId);
  });

  it('closes without asking when the session ends, also during the question', async () => {
    await start();
    await addExpense();
    app.type('Amount', '12.50');
    app.clickInSheet('Close');
    await app.asks('Discard this expense?');
    await app.openAddress('/welcome');
    await app.openAddress('/invitation#secret');

    await app.sheetCloses();
    await waitFor(() => expect(app.question()).toBeNull());
  });

  it('asks before going back from a category', async () => {
    await start();
    app.click('Categories');
    await app.sheetShows('Expenses');
    app.clickInSheet('New expense category');
    await app.sheetShows('New category');
    app.type('Name', 'Pets');
    app.clickInSheet('Back');

    await app.asks('Discard your changes?');
    await app.answerQuestion('Discard');
    await app.sheetShows('Expenses');

    app.clickInSheet('New expense category');
    await app.sheetShows('New category');
    app.clickInSheet('Back');
    await app.sheetShows('Expenses');
    expect(app.question()).toBeNull();
  });

  it('asks before a new household is discarded', async () => {
    await start();
    app.click('Household');
    await app.shows('Create a household');
    app.click('Create a household');
    await app.sheetShows('Your name');
    app.type('Name of the household', 'Beach house');
    app.clickInSheet('Close');

    await app.asks('Discard your changes?');
  });

  describe('with a household', () => {
    const URL = '/api/spaces/household-id';
    const transfer = (fromId: string, toId: string, amount: string) => ({
      fromId,
      fromSharedAccount: false,
      toId,
      toSharedAccount: false,
      amount,
    });
    const POSITIONS = [
      {
        currency: 'EUR',
        positions: [
          { memberId: 'user-id', amount: '20.00' },
          { memberId: 'bruno-id', amount: '-20.00' },
        ],
        suggestedTransfers: [transfer('bruno-id', 'user-id', '20.00')],
      },
      {
        currency: 'GBP',
        positions: [
          { memberId: 'user-id', amount: '-5.00' },
          { memberId: 'bruno-id', amount: '5.00' },
        ],
        suggestedTransfers: [transfer('user-id', 'bruno-id', '5.00')],
      },
    ];

    async function open(): Promise<void> {
      await app.openHousehold(householdSpace('OWNER'));
      await app.answer(`${URL}/members`, [member('user-id', 'Ana', 'OWNER'), BRUNO]);
      await app.answerHousehold([], [category('food', 'GROCERIES')], undefined, {
        positions: POSITIONS,
      });
      await app.shows('Settle up');
    }

    async function settleUp(): Promise<void> {
      app.click('Settle up');
      await app.answer(`${URL}/positions`, POSITIONS);
      await app.sheetShows('Bruno to Ana');
    }

    it('does not count a suggested transfer as a change', async () => {
      await open();
      await settleUp();
      app.sheet()!.querySelectorAll<HTMLElement>('.suggestion')[1].click();
      app.clickInSheet('Close');

      await app.sheetCloses();
    });

    it('asks before it discards a transfer', async () => {
      await open();
      await settleUp();
      app.type('Amount', '3');
      app.clickInSheet('Close');

      await app.asks('Discard this transfer?');
    });
  });

  it('asks before a new name is discarded', async () => {
    await start(meWith(householdSpace('OWNER')));
    app.click('Settings');
    await app.answer('/api/spaces/household-id/members', [member('user-id', 'Ana', 'OWNER')]);
    await app.sheetShows('Your name');
    app.sheet()!.querySelector<HTMLElement>('#pl-setting-displayName-household-id')!.click();
    await waitFor(() => expect(app.field('Your name')).not.toBeNull());
    app.type('Your name', 'Anita');
    app.clickInSheet('Back');

    await app.asks('Discard your changes?');
  });
});
