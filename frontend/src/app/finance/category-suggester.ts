import { inject, Injectable } from '@angular/core';
import { EntryKind } from './category';
import { CategoryStore } from './category-store';
import { commonCategory } from './common-counterparties';
import { CounterpartyStore } from './counterparty-store';

/** Suggests a category from what the user chose before, then from a built-in list (ADR-0015). */
@Injectable({ providedIn: 'root' })
export class CategorySuggester {
  private readonly categories = inject(CategoryStore);
  private readonly counterparties = inject(CounterpartyStore);

  suggest(kind: EntryKind, counterparty: string): string | null {
    const usable = this.categories.ofKind(kind).filter(({ archived }) => !archived);
    const lastId = this.counterparties.lastCategoryId(kind, counterparty);
    const last = usable.find(({ id }) => id === lastId);
    if (last) return last.id;
    const starterKey = commonCategory(kind, counterparty);
    return (starterKey && usable.find((each) => each.starterKey === starterKey)?.id) || null;
  }
}
