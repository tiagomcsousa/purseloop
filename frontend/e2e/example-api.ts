import { Page } from '@playwright/test';

const category = (id: string, kind: string, starterKey: string, icon: string, colour: string) => ({
  id,
  kind,
  starterKey,
  icon,
  colour,
  name: null,
  archived: false,
});
const CATEGORIES = [
  category('home', 'EXPENSE', 'HOUSING', 'HOME', 'BLUE'),
  category('eating', 'EXPENSE', 'EATING_OUT', 'RESTAURANT', 'ORANGE'),
  category('food', 'EXPENSE', 'GROCERIES', 'CART', 'AQUA'),
  category('bills', 'EXPENSE', 'BILLS', 'BOLT', 'YELLOW'),
  category('leisure', 'EXPENSE', 'LEISURE', 'GAMEPAD', 'MAGENTA'),
  category('other', 'EXPENSE', 'OTHER', 'DOTS', 'GREY'),
  category('salary', 'INCOME', 'SALARY', 'CASH', 'GREEN'),
  category('gifts', 'INCOME', 'GIFTS', 'GIFT', 'MAGENTA'),
];

const total = (kind: string, categoryId: string, amount: string, currency = 'EUR') => ({
  kind,
  categoryId,
  currency,
  amount,
  householdCategory: null as object | null,
});
const SUMMARY = {
  totals: [
    { currency: 'EUR', spent: '1268.75', earned: '2010.00' },
    { currency: 'GBP', spent: '24.00', earned: '0.00' },
  ],
  categories: [
    total('EXPENSE', 'home', '750.00'),
    total('EXPENSE', 'food', '295.30'),
    total('EXPENSE', 'eating', '100.54'),
    total('EXPENSE', 'bills', '81.40'),
    total('EXPENSE', 'leisure', '41.51'),
    total('EXPENSE', 'leisure', '24.00', 'GBP'),
    total('INCOME', 'salary', '1950.00'),
    total('INCOME', 'gifts', '60.00'),
  ],
};

const entry = (id: string, kind: string, amount: string, categoryId: string, shop: string) => ({
  id,
  kind,
  amount,
  currency: 'EUR',
  date: new Date().toISOString().slice(0, 10),
  categoryId,
  counterparty: shop,
  description: null,
  payerId: null as string | null,
  paidFromSharedAccount: false,
  addedBy: null as string | null,
  locked: false,
  split: null as object | null,
});
const shared = (id: string, amount: string, categoryId: string, shop: string, payerId: string) => ({
  ...entry(id, 'EXPENSE', amount, categoryId, shop),
  payerId,
  addedBy: 'user',
});
const equally = (user: string, bruno: string) => ({
  method: 'EQUAL',
  shares: [
    { memberId: 'user', amount: user, percentage: null },
    { memberId: 'bruno', amount: bruno, percentage: null },
  ],
});
const HOUSEHOLD_EXPENSES = [
  { ...shared('h1', '82.45', 'food', 'Supermarket', 'bruno'), split: equally('41.22', '41.23') },
  { ...shared('h2', '750.00', 'home', 'Rent', 'user'), split: equally('375.00', '375.00') },
  {
    ...shared('h3', '12.00', 'leisure', 'Cinema', 'bruno'),
    split: { method: 'EQUAL', shares: [{ memberId: 'bruno', amount: '12.00', percentage: null }] },
  },
];

const transfer = (id: string, fromId: string | null, toId: string | null, amount: string) => ({
  id,
  ...between(fromId, toId, amount),
  currency: 'EUR',
  date: new Date().toISOString().slice(0, 10),
  addedBy: 'bruno',
  locked: false,
});
function between(fromId: string | null, toId: string | null, amount: string) {
  return {
    fromId,
    fromSharedAccount: fromId === null,
    toId,
    toSharedAccount: toId === null,
    amount,
  };
}
const TRANSFERS = [transfer('h0', 'bruno', 'user', '300.00')];
const positions = (currency: string, user: string, bruno: string, ...suggested: object[]) => ({
  currency,
  positions: [
    { memberId: 'user', amount: user },
    { memberId: 'bruno', amount: bruno },
  ],
  suggestedTransfers: suggested,
});
const TO_SETTLE = [
  positions('EUR', '33.78', '-33.78', between('bruno', 'user', '33.78')),
  positions('GBP', '-12.00', '12.00', between('user', 'bruno', '12.00')),
];

const SHARED_ACCOUNT = {
  entries: [
    {
      ...shared('a5', '800.00', 'home', 'Rent', 'user'),
      payerId: null,
      paidFromSharedAccount: true,
      split: equally('400.00', '400.00'),
    },
    { ...shared('a4', '100.00', 'food', 'Supermarket', 'bruno'), split: equally('50.00', '50.00') },
  ],
  transfers: [
    transfer('a3', 'user', null, '400.00'),
    transfer('a2', 'bruno', null, '320.00'),
    transfer('a1', null, 'bruno', '20.00'),
  ],
  toSettle: [
    positions(
      'EUR',
      '-50.00',
      '-50.00',
      between('user', null, '50.00'),
      between('bruno', null, '50.00'),
    ),
  ],
};

const PETS = { name: 'Pets', icon: 'PAW', colour: 'RED' };
const share = (entryId: string, amount: string, categoryId: string, shop: string) => ({
  entryId,
  spaceId: 'household',
  amount,
  currency: 'EUR',
  date: new Date().toISOString().slice(0, 10),
  categoryId,
  householdCategory: categoryId === 'pets' ? PETS : null,
  counterparty: shop,
  description: null,
});
const SHARES = [
  share('h1', '41.22', 'food', 'Supermarket'),
  share('h4', '18.50', 'pets', 'Vet'),
  // From a household that the user left.
  { ...share('g1', '9.90', 'bills', 'Internet'), spaceId: 'former' },
];
const SUMMARY_WITH_SHARES = {
  totals: [{ currency: 'EUR', spent: '128.57', earned: '1950.00' }],
  categories: [
    total('EXPENSE', 'food', '100.17'),
    { ...total('EXPENSE', 'pets', '18.50'), householdCategory: PETS },
    total('EXPENSE', 'bills', '9.90'),
    total('INCOME', 'salary', '1950.00'),
  ],
};

const HOUSEHOLD_SUMMARY = {
  totals: [
    { currency: 'EUR', spent: '960.35', earned: '0.00' },
    { currency: 'GBP', spent: '24.00', earned: '0.00' },
  ],
  categories: [
    total('EXPENSE', 'home', '750.00'),
    total('EXPENSE', 'food', '116.95'),
    total('EXPENSE', 'bills', '81.40'),
    total('EXPENSE', 'leisure', '12.00'),
    total('EXPENSE', 'leisure', '24.00', 'GBP'),
  ],
};

const PERSONAL = {
  id: 'space',
  type: 'PERSONAL',
  role: 'OWNER',
  defaultCurrency: 'EUR',
  name: null,
  displayName: null,
};
const HOUSEHOLD = {
  ...PERSONAL,
  id: 'household',
  type: 'HOUSEHOLD',
  name: 'Home',
  displayName: 'Ana',
};

const invitation = (id: string, daysAgo: number) => {
  const created = new Date();
  created.setDate(created.getDate() - daysAgo);
  created.setHours(9, 30);
  const expires = new Date(created);
  expires.setDate(expires.getDate() + 7);
  return { id, createdAt: created.toISOString(), expiresAt: expires.toISOString() };
};
const MEMBERS = [
  { userId: 'user', displayName: 'Ana', role: 'OWNER' },
  { userId: 'bruno', displayName: 'Bruno', role: 'MEMBER' },
];
const USUAL_SPLIT = {
  method: 'EQUAL',
  shares: MEMBERS.map(({ userId }) => ({ memberId: userId, percentage: null })),
};
export const INVITATION_LINK = '/invitation#example';
export const USED_LINK = '/invitation#used';

const PERSONAL_ENTRIES = {
  entries: [
    entry('e1', 'EXPENSE', '58.95', 'food', 'Supermarket'),
    entry('e2', 'INCOME', '1950.00', 'salary', 'Work'),
  ],
  transfers: [],
  shares: [],
  nextCursor: null,
};
const ANSWERS: [RegExp, unknown][] = [
  [/\/categories$/, CATEGORIES],
  [/\/counterparties$/, []],
  [/\/summary$/, SUMMARY],
  [/\/entries$/, PERSONAL_ENTRIES],
];

interface Options {
  alone: boolean;
  wasReset: boolean;
  sharedAccount: boolean;
  settled: boolean;
  /** Bruno is a former member. */
  brunoLeft: boolean;
  brunoIsOwner: boolean;
}

/** Made-up answers, so that the pictures are always the same and nothing is stored. */
export async function useExampleApi(page: Page): Promise<Options> {
  const options: Options = {
    alone: true,
    wasReset: false,
    sharedAccount: false,
    settled: false,
    brunoLeft: false,
    brunoIsOwner: false,
  };
  let hasHousehold = false;
  const ana = () => (options.brunoIsOwner ? 'MEMBER' : 'OWNER');
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/me') {
      const household = { ...HOUSEHOLD, role: ana() };
      const spaces = hasHousehold ? [PERSONAL, household] : [PERSONAL];
      return route.fulfill({ json: { id: 'user', spaces } });
    }
    if (pathname === '/api/households') {
      hasHousehold = true;
      return route.fulfill({ json: HOUSEHOLD });
    }
    if (pathname === '/api/invitations/preview') {
      return route.request().postDataJSON().secret === 'example'
        ? route.fulfill({ json: { householdName: 'Home' } })
        : route.fulfill({ status: 410, json: { code: 'identity.invitation.used' } });
    }
    if (pathname.endsWith('/members')) {
      const [user, bruno] = MEMBERS;
      const all = [
        { ...user, role: ana() },
        { ...bruno, role: options.brunoIsOwner ? 'OWNER' : 'MEMBER' },
      ];
      return route.fulfill({ json: options.alone || options.brunoLeft ? all.slice(0, 1) : all });
    }
    if (pathname.endsWith('/former-members')) {
      return route.fulfill({
        json: options.brunoLeft ? [{ userId: 'bruno', displayName: 'Bruno' }] : [],
      });
    }
    if (route.request().method() === 'DELETE' && pathname.includes('/members/')) {
      if (pathname.endsWith('/bruno')) options.brunoLeft = true;
      else hasHousehold = false;
      return route.fulfill({ status: 204 });
    }
    if (pathname.endsWith('/invitations')) {
      const created = invitation('new', 0);
      return route.request().method() === 'POST'
        ? route.fulfill({ json: { ...created, secret: 'ExAmPlE'.repeat(6) + 'x' } })
        : route.fulfill({ json: [invitation('old', 3), created] });
    }
    if (pathname === '/api/spaces/household/usual-split') {
      return route.fulfill({ json: { ...USUAL_SPLIT, wasReset: options.wasReset } });
    }
    if (pathname === '/api/spaces/household/shared-account') {
      if (route.request().method() === 'PUT') options.sharedAccount = true;
      return route.fulfill({ json: { enabled: options.sharedAccount } });
    }
    if (pathname === '/api/spaces/household/categories') {
      return route.fulfill({ json: CATEGORIES.filter(({ kind }) => kind === 'EXPENSE') });
    }
    if (pathname === '/api/spaces/household/entries') {
      const recorded = options.sharedAccount
        ? SHARED_ACCOUNT
        : { entries: HOUSEHOLD_EXPENSES, transfers: TRANSFERS };
      const { entries, transfers } = options.alone ? { entries: [], transfers: [] } : recorded;
      const locked = options.brunoLeft;
      return route.fulfill({
        json: {
          entries: entries.map((each) => ({ ...each, locked })),
          transfers: transfers.map((each) => ({ ...each, locked })),
          shares: [],
          nextCursor: null,
        },
      });
    }
    if (pathname === '/api/spaces/household/positions') {
      return route.fulfill({
        json:
          options.alone || options.settled
            ? []
            : options.sharedAccount
              ? SHARED_ACCOUNT.toSettle
              : TO_SETTLE,
      });
    }
    if (pathname === '/api/spaces/household/summary') {
      const nothing = { totals: [], categories: [] };
      return route.fulfill({ json: options.alone ? nothing : HOUSEHOLD_SUMMARY });
    }
    const expense = HOUSEHOLD_EXPENSES.find(({ id }) => pathname.endsWith(`/entries/${id}`));
    if (expense) return route.fulfill({ json: expense });
    if (!options.alone && pathname === '/api/spaces/space/entries') {
      const personal = {
        ...PERSONAL_ENTRIES,
        transfers: hasHousehold ? TRANSFERS : [],
        shares: SHARES,
      };
      return route.fulfill({ json: personal });
    }
    if (!options.alone && pathname === '/api/spaces/space/summary') {
      return route.fulfill({ json: SUMMARY_WITH_SHARES });
    }
    const answer = ANSWERS.find(([path]) => path.test(pathname));
    if (route.request().method() !== 'GET' || !answer) return route.abort();
    await route.fulfill({ json: answer[1] });
  });
  return options;
}
