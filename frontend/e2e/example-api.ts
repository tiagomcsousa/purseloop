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
  addedBy: null as string | null,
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

const TRANSFERS = [
  {
    id: 'h0',
    fromId: 'bruno',
    toId: 'user',
    amount: '300.00',
    currency: 'EUR',
    date: new Date().toISOString().slice(0, 10),
    addedBy: 'bruno',
  },
];
const positions = (currency: string, user: string, bruno: string, suggested: object) => ({
  currency,
  positions: [
    { memberId: 'user', amount: user },
    { memberId: 'bruno', amount: bruno },
  ],
  suggestedTransfers: [suggested],
});
const TO_SETTLE = [
  positions('EUR', '33.78', '-33.78', { fromId: 'bruno', toId: 'user', amount: '33.78' }),
  positions('GBP', '-12.00', '12.00', { fromId: 'user', toId: 'bruno', amount: '12.00' }),
];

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

const ANSWERS: [RegExp, unknown][] = [
  [/\/me$/, { id: 'user', spaces: [PERSONAL] }],
  [/\/categories$/, CATEGORIES],
  [/\/counterparties$/, []],
  [/\/summary$/, SUMMARY],
  [
    /\/entries$/,
    {
      entries: [
        entry('e1', 'EXPENSE', '58.95', 'food', 'Supermarket'),
        entry('e2', 'INCOME', '1950.00', 'salary', 'Work'),
      ],
      transfers: [],
      nextCursor: null,
    },
  ],
];

/** Made-up answers, so that the pictures are always the same and nothing is stored. */
export async function useExampleApi(page: Page): Promise<{ alone: boolean; wasReset: boolean }> {
  const options = { alone: true, wasReset: false };
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/households') return route.fulfill({ json: HOUSEHOLD });
    if (pathname === '/api/invitations/preview') {
      return route.request().postDataJSON().secret === 'example'
        ? route.fulfill({ json: { householdName: 'Home' } })
        : route.fulfill({ status: 410, json: { code: 'identity.invitation.used' } });
    }
    if (pathname.endsWith('/members')) {
      return route.fulfill({ json: options.alone ? MEMBERS.slice(0, 1) : MEMBERS });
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
    if (pathname === '/api/spaces/household/categories') {
      return route.fulfill({ json: CATEGORIES.filter(({ kind }) => kind === 'EXPENSE') });
    }
    if (pathname === '/api/spaces/household/entries') {
      const entries = options.alone ? [] : HOUSEHOLD_EXPENSES;
      const transfers = options.alone ? [] : TRANSFERS;
      return route.fulfill({ json: { entries, transfers, nextCursor: null } });
    }
    if (pathname === '/api/spaces/household/positions') {
      return route.fulfill({ json: options.alone ? [] : TO_SETTLE });
    }
    if (pathname === '/api/spaces/household/summary') {
      const nothing = { totals: [], categories: [] };
      return route.fulfill({ json: options.alone ? nothing : HOUSEHOLD_SUMMARY });
    }
    const answer = ANSWERS.find(([path]) => path.test(pathname));
    if (route.request().method() !== 'GET' || !answer) return route.abort();
    await route.fulfill({ json: answer[1] });
  });
  return options;
}
