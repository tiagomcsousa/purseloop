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
export async function useExampleApi(page: Page): Promise<void> {
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/households') return route.fulfill({ json: HOUSEHOLD });
    const answer = ANSWERS.find(([path]) => path.test(pathname));
    if (route.request().method() !== 'GET' || !answer) return route.abort();
    await route.fulfill({ json: answer[1] });
  });
}
