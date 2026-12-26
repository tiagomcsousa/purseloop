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
});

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
      nextCursor: null,
    },
  ],
];

/** Made-up answers, so that the pictures are always the same and nothing is stored. */
export async function useExampleApi(page: Page): Promise<{ alone: boolean }> {
  const options = { alone: true };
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
    const answer = ANSWERS.find(([path]) => path.test(pathname));
    if (route.request().method() !== 'GET' || !answer) return route.abort();
    await route.fulfill({ json: answer[1] });
  });
  return options;
}
