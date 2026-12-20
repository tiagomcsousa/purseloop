import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LanguageService } from '../language/language-service';
import { formatAmount } from './amount';
import { formatDay } from './calendar';
import { categoryName } from './category';
import { CategoryIcon } from './category-icon';
import { CategoryStore } from './category-store';
import { Entry } from './entry';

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
  private readonly locale = inject(LanguageService).locale;

  protected readonly category = computed(() => this.categories.find(this.entry().categoryId));
  protected readonly amount = computed(() => {
    const { kind, amount, currency } = this.entry();
    return (kind === 'INCOME' ? '+' : '−') + formatAmount(amount, currency, this.locale());
  });

  /** Outside its day, a row needs its date too. */
  protected label(
    { title, details }: { title: string; details: string },
    t: (key: string) => string,
  ): string {
    const { kind, date } = this.entry();
    const parts = [
      t(`entries.kind.${kind}`),
      title,
      details,
      this.amount(),
      formatDay(date, this.locale()),
    ];
    return parts.filter(Boolean).join(', ');
  }

  /** The counterparty is the title. Without one, the category is. */
  protected lines(t: (key: string) => string): { title: string; details: string } {
    const { counterparty, description } = this.entry();
    const category = this.category();
    const name = category ? categoryName(category, t) : '';
    return {
      title: counterparty ?? name,
      details: [counterparty && name, description].filter(Boolean).join(' · '),
    };
  }
}
