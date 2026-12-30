import { Component, computed, inject, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { chevronDown } from 'ionicons/icons';
import { LanguageService } from '../../../language/language-service';
import { CurrentSpace } from '../../../space/current-space';
import { LoadState } from '../../../ui/load-state/load-state';
import {
  amountParts,
  formatAmount,
  formatShare,
  formatSigned,
  signOf,
  subtract,
} from '../../amounts/amount';
import { CATEGORY_COLOURS, categoryName } from '../../categories/category';
import { CategoryFilter } from '../../categories/category-filter';
import { CategoryIcon } from '../../categories/category-icon/category-icon';
import { CategoryStore } from '../../categories/category-store';
import { Donut, DonutPart } from '../donut/donut';
import { CategoryShare, SummaryStore, Totals } from '../summary-store';

const SHORT_LIST = 3;
const MAX_IN_CENTRE = 2;
const FIGURES = ['spent', 'earned', 'balance'] as const;

type Figure = (typeof FIGURES)[number];

/**
 * The totals of the selected period. The personal ones are drawn directly on the header's gradient. Those of a household,
 * which has no incomes, are drawn on a card.
 */
@Component({
  imports: [CategoryIcon, Donut, IonIcon, LoadState, TranslocoDirective],
  selector: 'pl-summary-view',
  templateUrl: './summary-view.html',
  styleUrl: './summary-view.scss',
  host: { '[class.pl-dark-categories]': '!isHousehold()' },
})
export class SummaryView {
  protected readonly isHousehold = inject(CurrentSpace).isHousehold;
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

  /** What the donut and the list below it show. */
  protected readonly figure = signal<Figure>('spent');
  protected readonly tabs = computed(() =>
    FIGURES.map((figure) => ({ figure, amount: this.format(figure, this.store.main()) })),
  );
  protected readonly overspent = computed(() => balanceOf(this.store.main()).startsWith('-'));

  protected readonly shares = computed(() =>
    this.figure() === 'earned' ? this.store.earning() : this.store.spending(),
  );
  protected readonly donut = computed<DonutPart[]>(() =>
    this.figure() === 'balance' ? this.balanceParts() : this.categoryParts(),
  );
  /** Only the lengths are numbers. The amounts stay exact. */
  protected readonly versus = computed(() => {
    const { spent, earned } = this.store.main();
    const largest = Math.max(Number(spent), Number(earned)) || 1;
    return [
      { figure: 'earned', amount: this.money(earned), length: Number(earned) / largest },
      { figure: 'spent', amount: this.money(spent), length: Number(spent) / largest },
    ];
  });
  /** The part of what was earned that was not spent. */
  protected readonly kept = computed(() => {
    const { spent, earned } = this.store.main();
    const share = 1 - Number(spent) / Number(earned);
    return share > 0 ? this.share(share) : null;
  });

  protected readonly centre = computed(() => {
    const amount = this.store.selected()?.amount ?? valueOf(this.figure(), this.store.main());
    const parts = amountParts(amount.replace('-', ''), this.store.currency(), this.locale());
    const sign = this.figure() === 'balance' ? signOf(amount) : '';
    return sign ? [{ text: sign, minor: false, isSymbol: false }, ...parts] : parts;
  });
  protected readonly centreLength = computed(
    () =>
      this.centre()
        .map(({ text }) => text)
        .join('').length,
  );
  /** The figure in other currencies, which are never added to the main one. */
  protected readonly others = computed(() =>
    this.store
      .others()
      .filter((totals) => /[1-9]/.test(valueOf(this.figure(), totals)))
      .map((totals) => this.format(this.figure(), totals)),
  );
  protected readonly fitsInCentre = computed(() => this.others().length <= MAX_IN_CENTRE);

  protected show(figure: Figure): void {
    if (figure === this.figure()) return;
    this.figure.set(figure);
    this.expanded.set(false);
    this.filter.clear();
  }

  protected money(amount: string, currency = this.store.currency()): string {
    return formatAmount(amount, currency, this.locale());
  }

  protected barLabel(
    { category, amount, share }: CategoryShare,
    t: (key: string) => string,
  ): string {
    const mark = category.ofHousehold && t('categories.ofHousehold');
    return [categoryName(category, t), mark, this.money(amount), this.share(share)]
      .filter(Boolean)
      .join(', ');
  }

  protected share(share: number): string {
    return formatShare(share, this.locale());
  }

  private format(figure: Figure, totals: Totals): string {
    const value = valueOf(figure, totals);
    return figure === 'balance'
      ? formatSigned(value, totals.currency, this.locale())
      : this.money(value, totals.currency);
  }

  private categoryParts(): DonutPart[] {
    return this.shares()
      .map(({ category: { id, colour }, share }) => ({ id, colour, share }))
      .sort((a, b) => CATEGORY_COLOURS.indexOf(a.colour) - CATEGORY_COLOURS.indexOf(b.colour))
      .map((part) => ({ ...part, colour: `var(--pl-category-${part.colour.toLowerCase()})` }));
  }

  private balanceParts(): DonutPart[] {
    const spent = Number(this.store.main().spent);
    const earned = Number(this.store.main().earned);
    const whole = Math.max(spent, earned);
    if (!whole) return [];
    const rest = earned < spent ? 'overspent' : 'earned';
    return [
      { id: 'covered', colour: 'var(--spent)', share: Math.min(spent, earned) / whole },
      { id: 'rest', colour: `var(--${rest})`, share: Math.abs(earned - spent) / whole },
    ].filter(({ share }) => share > 0);
  }
}

function valueOf(figure: Figure, totals: Totals): string {
  return figure === 'balance' ? balanceOf(totals) : totals[figure];
}

function balanceOf({ earned, spent }: Totals): string {
  return subtract(earned, spent);
}
