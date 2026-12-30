import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HouseholdStore } from '../../../household/household-store';
import { LanguageService } from '../../../language/language-service';
import { CurrentSpace } from '../../../space/current-space';
import { formatAmount } from '../../amounts/amount';
import { formatDay } from '../../dates/calendar';
import { categoryName } from '../../categories/category';
import { CategoryIcon } from '../../categories/category-icon/category-icon';
import { CategoryStore } from '../../categories/category-store';
import { Entry, titleAndDetails } from '../entry';

type Translate = (key: string, params?: object) => string;

@Component({
  imports: [CategoryIcon, TranslocoDirective],
  selector: 'pl-entry-row',
  templateUrl: './entry-row.html',
  styleUrl: './entry-row.scss',
})
export class EntryRow {
  readonly entry = input.required<Entry>();
  readonly opened = output();
  private readonly categories = inject(CategoryStore);
  private readonly household = inject(HouseholdStore);
  private readonly currentSpace = inject(CurrentSpace);
  private readonly locale = inject(LanguageService).locale;

  protected readonly category = computed(() => this.categories.find(this.entry().categoryId));
  protected readonly amount = computed(() => {
    const { kind, amount, currency } = this.entry();
    return (kind === 'INCOME' ? '+' : '−') + formatAmount(amount, currency, this.locale());
  });

  /** Outside its day, a row needs its date too. */
  protected label({ title, details }: { title: string; details: string }, t: Translate): string {
    const { kind, date, split } = this.entry();
    const category = this.category();
    const name = split && category ? categoryName(category, t) : '';
    const parts = [
      t(`entries.kind.${kind}`),
      title,
      name !== title && name,
      details,
      this.amount(),
      formatDay(date, this.locale()),
    ];
    return parts.filter(Boolean).join(', ');
  }

  protected lines(t: Translate): { title: string; details: string } {
    const lines = titleAndDetails(this.entry(), this.category(), t);
    if (!this.entry().split) return lines;
    return { ...lines, details: this.payerAndShare(t).filter(Boolean).join(' · ') };
  }

  /** Who paid is left out until the member is known, because they may have joined a moment ago. */
  private payerAndShare(t: Translate): (string | undefined)[] {
    const { payerId, paidFromSharedAccount, split, currency } = this.entry();
    const name = payerId ? this.household.nameOf(payerId) : undefined;
    const mine = split!.shares.find(({ memberId }) => memberId === this.currentSpace.myId());
    return [
      paidFromSharedAccount
        ? t('household.expense.paidFromSharedAccount')
        : name && t('household.expense.paidByName', { name }),
      mine
        ? t('household.expense.yourShare', {
            amount: formatAmount(mine.amount, currency, this.locale()),
          })
        : t('household.expense.noShare'),
    ];
  }
}
