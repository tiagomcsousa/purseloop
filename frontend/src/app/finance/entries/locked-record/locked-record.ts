import { Component, computed, inject, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HouseholdStore } from '../../../household/household-store';
import { LanguageService } from '../../../language/language-service';
import { SheetHeader } from '../../../ui/sheet-header/sheet-header';
import { formatDay } from '../../dates/calendar';
import { categoryName } from '../../categories/category';
import { CategoryStore } from '../../categories/category-store';
import { Entry, isTransfer } from '../entry';
import { Transfer } from '../../settling/settling';
import { SettlingStore } from '../../settling/settling-store';

/** An expense or a transfer that nobody can change, because someone in it is no longer in the household. */
@Component({
  imports: [SheetHeader, TranslocoDirective],
  selector: 'pl-locked-record',
  templateUrl: './locked-record.html',
  styleUrl: './locked-record.scss',
  host: { class: 'ion-content-scroll-host' },
})
export class LockedRecord {
  readonly record = input.required<Entry | Transfer>();
  protected readonly store = inject(SettlingStore);
  private readonly categories = inject(CategoryStore);
  private readonly locale = inject(LanguageService).locale;
  protected readonly categoryName = categoryName;

  protected readonly expense = computed(() => {
    const record = this.record();
    return isTransfer(record) ? undefined : record;
  });
  protected readonly transfer = computed(() => {
    const record = this.record();
    return isTransfer(record) ? record : undefined;
  });
  protected readonly category = computed(() => {
    const expense = this.expense();
    return expense && this.categories.find(expense.categoryId);
  });
  protected readonly day = computed(() => formatDay(this.record().date, this.locale()));

  constructor() {
    inject(HouseholdStore).reload();
  }

  protected amountOf(amount = this.record().amount): string {
    return this.store.amountOf({ amount, currency: this.record().currency });
  }
}
