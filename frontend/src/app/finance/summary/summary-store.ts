import { httpResource } from '@angular/common/http';
import { computed, effect, inject, Injectable, linkedSignal } from '@angular/core';
import { CurrentSpace } from '../../space/current-space';
import { Category, EntryKind, HouseholdCategory, ofHousehold } from '../categories/category';
import { CategoryFilter } from '../categories/category-filter';
import { CategoryStore } from '../categories/category-store';
import { EntryStore } from '../entries/entry-store';
import { reloadAfterChanges } from '../shared/reload-after-changes';
import { SelectedPeriod } from '../dates/selected-period';

export interface Totals {
  currency: string;
  spent: string;
  earned: string;
}

interface Summary {
  totals: Totals[];
  /** Largest first within each kind and currency. */
  categories: {
    kind: EntryKind;
    categoryId: string;
    currency: string;
    amount: string;
    /** Only when the household created the category, in the personal space. */
    householdCategory: HouseholdCategory | null;
  }[];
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
    const url = this.currentSpace.url('/summary');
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
  /** Those of the last summary, also while another period loads. */
  private readonly householdCategories = linkedSignal<Summary | undefined, Category[]>({
    source: this.summary,
    computation: (summary, previous) =>
      summary?.categories.flatMap(({ categoryId, householdCategory }) =>
        householdCategory ? [ofHousehold(categoryId, householdCategory)] : [],
      ) ??
      previous?.value ??
      [],
  });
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

  /** Also finds a category that the household created. */
  category(id: string): Category | undefined {
    return this.categories.find(id) ?? this.householdCategories().find((each) => each.id === id);
  }

  private sharesOf(kind: EntryKind, total: string): CategoryShare[] {
    return (this.summary()?.categories ?? [])
      .filter((each) => each.kind === kind && each.currency === this.currency())
      .map(({ categoryId, amount }) => ({
        category: this.category(categoryId) ?? unknownCategory(categoryId, kind),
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
