import { EntryKind } from './category';

export interface EntryDetails {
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

export interface Entry extends EntryDetails {
  id: string;
}

export interface EntryPage {
  entries: Entry[];
  nextCursor: string | null;
}
