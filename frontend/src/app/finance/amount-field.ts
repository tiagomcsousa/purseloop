import { Component, computed, inject, model, signal } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LanguageService } from '../language/language-service';
import { parseAmount } from './amount';
import { CURRENCIES, currencyName } from './currency';

@Component({
  imports: [TranslocoDirective],
  selector: 'pl-amount-field',
  templateUrl: './amount-field.html',
  styleUrl: './amount-field.scss',
})
export class AmountField {
  readonly amount = model.required<string>();
  readonly currency = model.required<string>();
  protected readonly locale = inject(LanguageService).locale;
  protected readonly left = signal(false);
  protected readonly currencyName = currencyName;
  protected readonly currencies = computed(() => [...new Set([...CURRENCIES, this.currency()])]);
  protected readonly placeholder = computed(() =>
    new Intl.NumberFormat(this.locale(), { minimumFractionDigits: 2 }).format(0),
  );
  protected readonly error = computed(() => {
    if (!this.amount().trim()) return null;
    const { error } = parseAmount(this.amount(), this.currency());
    // "0" is also how "0,50" starts, so wait until the user has finished typing.
    const unfinished = error === 'errors.finance.entry.amount_not_positive' && !this.left();
    return error && !unfinished ? error : null;
  });
}
