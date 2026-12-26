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
  split?: { method: 'EQUAL'; memberIds: string[] };
}

export interface Share {
  memberId: string;
  amount: string;
}

export interface Entry extends EntryFields {
  id: string;
  payerId: string | null;
  addedBy: string | null;
  split: { method: 'EQUAL'; shares: Share[] } | null;
}

export interface EntryPage {
  entries: Entry[];
  nextCursor: string | null;
}
