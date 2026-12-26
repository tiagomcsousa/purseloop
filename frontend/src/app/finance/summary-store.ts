import { httpResource } from '@angular/common/http';
import { computed, effect, inject, Injectable } from '@angular/core';
import { CurrentSpace } from '../space/current-space';
import { Category, EntryKind } from './category';
import { CategoryFilter } from './category-filter';
import { CategoryStore } from './category-store';
import { EntryStore } from './entry-store';
import { reloadAfterChanges } from './reload-after-changes';
import { SelectedPeriod } from './selected-period';

export interface Totals {
  currency: string;
  spent: string;
  earned: string;
}

interface Summary {
  totals: Totals[];
  /** Largest first within each kind and currency. */
  categories: { kind: EntryKind; categoryId: string; currency: string; amount: string }[];
}

export interface CategoryShare {
  category: Category;
  amount: string;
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
    const url = this.currentSpace.isHousehold() ? undefined : this.currentSpace.url('/summary');
    return url ? { url, params: { period: this.period.value() } } : undefined;
  });
  private readonly summary = computed(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );

  /** The currency of the donut, the tabs and the bars. */
  readonly currency = this.currentSpace.defaultCurrency;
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
  readonly spending = computed(() => this.sharesOf('EXPENSE', this.main().spent));
  readonly earning = computed(() => this.sharesOf('INCOME', this.main().earned));
  readonly selected = computed(() =>
    [...this.spending(), ...this.earning()].find(
      ({ category }) => category.id === this.filter.id(),
    ),
  );

  constructor() {
    reloadAfterChanges(this.resource, inject(EntryStore).changes);
    effect(() => {
      if (this.summary() && this.filter.id() && !this.selected()) this.filter.clear();
    });
  }

  private sharesOf(kind: EntryKind, total: string): CategoryShare[] {
    return (this.summary()?.categories ?? [])
      .filter((each) => each.kind === kind && each.currency === this.currency())
      .map(({ categoryId, amount }) => ({
        category: this.categories.find(categoryId) ?? unknownCategory(categoryId, kind),
        amount,
        share: Number(amount) / Number(total),
      }));
  }
}

/** Its money still counts, even if the category was added on another device a moment ago. */
function unknownCategory(id: string, kind: EntryKind): Category {
  return {
    id,
    kind,
    starterKey: 'OTHER',
    name: null,
    icon: 'DOTS',
    colour: 'GREY',
    archived: true,
  };
}
