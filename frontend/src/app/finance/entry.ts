import { EntryKind } from './category';
import { Transfer } from './settling';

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
  /** Nobody when the shared account paid. */
  payerId?: string | null;
  paidFromSharedAccount?: boolean;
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
  paidFromSharedAccount: boolean;
  addedBy: string | null;
  split: { method: SplitMethod; shares: Share[] } | null;
}

/** Transfers share the order and the pages of the entries, newest first. */
export interface EntryPage {
  entries: Entry[];
  transfers: Transfer[];
  nextCursor: string | null;
}
