import { Category, categoryName, EntryKind, HouseholdCategory } from '../categories/category';
import { Transfer } from '../settling/settling';

interface EntryFields {
  kind: EntryKind;
  /** A decimal string, for example 12.50. */
  amount: string;
  currency: string;
  /** A calendar date, for example 2026-12-19. */
  date: string;
  categoryId: string;
  counterparty: string | null;
  description: string | null;
}

/** What to send. Only a household expense has a payer and a split. */
export interface EntryDetails extends EntryFields {
  payerId?: string | null;
  paidFromSharedAccount?: boolean;
  split?: SplitDetails;
}

export interface NewEntry extends EntryDetails {
  personalEntryId?: string;
}

export type SplitMethod = 'EQUAL' | 'EXACT' | 'PERCENTAGE';

export type SplitDetails =
  | { method: 'EQUAL'; memberIds: string[] }
  | { method: 'EXACT'; shares: { memberId: string; amount: string }[] }
  | { method: 'PERCENTAGE'; shares: { memberId: string; percentage: string }[] };

export interface Share {
  memberId: string;
  amount: string;
  /** Only in a split by percentages. */
  percentage: string | null;
}

export interface Entry extends EntryFields {
  id: string;
  payerId: string | null;
  paidFromSharedAccount: boolean;
  addedBy: string | null;
  /** Someone in it is no longer in the household, so nobody can change or delete it. */
  locked: boolean;
  split: { method: SplitMethod; shares: Share[] } | null;
}

/** What the user bears of a household expense. It only has what they can still see after they left. */
export interface OwnShare extends Pick<
  EntryFields,
  'amount' | 'currency' | 'date' | 'categoryId' | 'counterparty' | 'description'
> {
  entryId: string;
  spaceId: string;
  /** Only when the household created the category. A built-in one is joined with the user's own. */
  householdCategory: HouseholdCategory | null;
}

export type Row = Entry | Transfer | OwnShare;

export const isTransfer = (row: Row): row is Transfer => 'fromId' in row;
export const isOwnShare = (row: Row): row is OwnShare => 'entryId' in row;
export const rowId = (row: Row) => (isOwnShare(row) ? row.entryId : row.id);

/** Both are already in order. IDs follow the order of creation. */
export function merged<T extends Row>(rows: T[], others: T[]): T[] {
  const all: T[] = [];
  let next = 0;
  for (const row of rows) {
    while (next < others.length && isNewer(others[next], row)) all.push(others[next++]);
    all.push(row);
  }
  return [...all, ...others.slice(next)];
}

function isNewer(a: Row, b: Row): boolean {
  return a.date === b.date ? rowId(a) > rowId(b) : a.date > b.date;
}

/** The counterparty is the title. Without one, the category is. */
export function titleAndDetails(
  { counterparty, description }: Pick<EntryFields, 'counterparty' | 'description'>,
  category: Category | undefined,
  t: (key: string) => string,
): { title: string; details: string } {
  const name = category ? categoryName(category, t) : '';
  return {
    title: counterparty ?? name,
    details: [counterparty && name, description].filter(Boolean).join(' · '),
  };
}

/** All lists share one order and the pages, newest first. Only a personal space has shares. */
export interface EntryPage {
  entries: Entry[];
  transfers: Transfer[];
  shares: OwnShare[];
  nextCursor: string | null;
}
