import { httpResource } from '@angular/common/http';
import { computed, effect, inject, Injectable } from '@angular/core';
import { CurrentSpace } from '../space/current-space';
import { subtract } from './amount';
import { Category } from './category';
import { CategoryFilter } from './category-filter';
import { CategoryStore } from './category-store';
import { DEFAULT_CURRENCY } from './currency';
import { EntryStore } from './entry-store';
import { reloadAfterChanges } from './reload-after-changes';
import { SelectedPeriod } from './selected-period';

interface Totals {
  currency: string;
  spent: string;
  earned: string;
}

interface Summary {
  totals: Totals[];
  /** Largest first within each currency. */
  categories: { categoryId: string; currency: string; spent: string }[];
}

export interface CategorySpending {
  category: Category;
  spent: string;
  /** From 0 to 1. */
  share: number;
}

/** The totals of the selected period. Currencies are never added together (ADR-0014). */
@Injectable({ providedIn: 'root' })
export class SummaryStore {
  private readonly currentSpace = inject(CurrentSpace);
  private readonly period = inject(SelectedPeriod);
  private readonly categories = inject(CategoryStore);
  private readonly filter = inject(CategoryFilter);

  readonly resource = httpResource<Summary>(() => {
    const url = this.currentSpace.url('/summary');
    return url ? { url, params: { period: this.period.value() } } : undefined;
  });
  private readonly summary = computed(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );

  /** The currency of the donut and the bars. */
  readonly currency = computed(() => DEFAULT_CURRENCY);
  readonly main = computed<Totals>(
    () =>
      this.summary()?.totals.find(({ currency }) => currency === this.currency()) ?? {
        currency: this.currency(),
        spent: '0',
        earned: '0',
      },
  );
  readonly others = computed(
    () => this.summary()?.totals.filter(({ currency }) => currency !== this.currency()) ?? [],
  );
  readonly difference = computed(() => subtract(this.main().earned, this.main().spent));
  readonly spending = computed<CategorySpending[]>(() => {
    const total = Number(this.main().spent);
    return (this.summary()?.categories ?? [])
      .filter(({ currency }) => currency === this.currency())
      .map(({ categoryId, spent }) => ({
        category: this.categories.find(categoryId) ?? unknownCategory(categoryId),
        spent,
        share: Number(spent) / total,
      }));
  });
  readonly selected = computed(() =>
    this.spending().find(({ category }) => category.id === this.filter.id()),
  );

  constructor() {
    reloadAfterChanges(this.resource, inject(EntryStore).changes);
    effect(() => {
      if (this.summary() && this.filter.id() && !this.selected()) this.filter.clear();
    });
  }
}

/** Its money still counts, even if the category was added on another device a moment ago. */
function unknownCategory(id: string): Category {
  return {
    id,
    kind: 'EXPENSE',
    starterKey: 'OTHER',
    name: null,
    icon: 'DOTS',
    colour: 'GREY',
    archived: true,
  };
}
