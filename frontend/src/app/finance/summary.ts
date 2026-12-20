import { Component, computed, inject, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { chevronDown } from 'ionicons/icons';
import { LanguageService } from '../language/language-service';
import { LoadState } from '../ui/load-state';
import { amountParts, formatAmount, formatShare } from './amount';
import { CategoryFilter } from './category-filter';
import { categoryName } from './category';
import { CategoryIcon } from './category-icon';
import { CategoryStore } from './category-store';
import { Donut } from './donut';
import { SummaryStore } from './summary-store';

const SHORT_LIST = 3;
const MAX_IN_CENTRE = 2;

/** The totals of the selected period, drawn directly on the header's gradient. */
@Component({
  imports: [CategoryIcon, Donut, IonIcon, LoadState, TranslocoDirective],
  selector: 'pl-summary',
  templateUrl: './summary.html',
  styleUrl: './summary.scss',
  host: { class: 'pl-dark-categories' },
})
export class Summary {
  protected readonly store = inject(SummaryStore);
  protected readonly filter = inject(CategoryFilter);
  private readonly categories = inject(CategoryStore).resource;
  private readonly locale = inject(LanguageService).locale;

  protected readonly shortList = SHORT_LIST;
  protected readonly moreIcon = chevronDown;
  protected readonly expanded = signal(false);
  protected readonly categoryName = categoryName;

  protected readonly ready = computed(
    () => this.store.resource.hasValue() && this.categories.hasValue(),
  );
  protected readonly pending = computed(() =>
    this.store.resource.hasValue() ? this.categories : this.store.resource,
  );
  protected readonly centre = computed(() =>
    amountParts(
      this.store.selected()?.spent ?? this.store.main().spent,
      this.store.currency(),
      this.locale(),
    ),
  );
  protected readonly centreLength = computed(
    () =>
      this.centre()
        .map(({ text }) => text)
        .join('').length,
  );
  protected readonly earned = computed(() => this.signed(this.store.main().earned));
  protected readonly difference = computed(() => this.signed(this.store.difference()));
  protected readonly otherSpent = computed(() => this.otherAmounts('spent'));
  protected readonly otherEarned = computed(() => this.otherAmounts('earned'));
  protected readonly fitsInCentre = computed(() => this.otherSpent().length <= MAX_IN_CENTRE);

  protected money(amount: string, currency = this.store.currency()): string {
    return formatAmount(amount, currency, this.locale());
  }

  protected share(share: number): string {
    return formatShare(share, this.locale());
  }

  private signed(amount: string): string {
    const sign = amount.startsWith('-') ? '−' : /[1-9]/.test(amount) ? '+' : '';
    return sign + this.money(amount.replace('-', ''));
  }

  private otherAmounts(what: 'spent' | 'earned'): string[] {
    return this.store
      .others()
      .filter((totals) => /[1-9]/.test(totals[what]))
      .map((totals) => this.money(totals[what], totals.currency));
  }
}
