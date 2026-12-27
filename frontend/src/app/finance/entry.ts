import { EntryKind } from './category';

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
  payerId?: string;
  split?: SplitDetails;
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
  addedBy: string | null;
  split: { method: SplitMethod; shares: Share[] } | null;
}

export interface EntryPage {
  entries: Entry[];
  nextCursor: string | null;
}
