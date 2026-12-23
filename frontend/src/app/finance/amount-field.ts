import { Component, computed, inject, model, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { chevronDown } from 'ionicons/icons';
import { LanguageService } from '../language/language-service';
import { CurrentSpace } from '../space/current-space';
import { amountParts, parseAmount } from './amount';
import { currencyName, currencyOptions } from './currency';

@Component({
  imports: [IonIcon, TranslocoDirective],
  selector: 'pl-amount-field',
  templateUrl: './amount-field.html',
  styleUrl: './amount-field.scss',
})
export class AmountField {
  readonly amount = model.required<string>();
  readonly currency = model.required<string>();
  protected readonly locale = inject(LanguageService).locale;
  private readonly defaultCurrency = inject(CurrentSpace).defaultCurrency;
  protected readonly left = signal(false);
  protected readonly openIcon = chevronDown;
  protected readonly currencyName = currencyName;
  protected readonly currencies = currencyOptions(() => [this.defaultCurrency(), this.currency()]);
  protected readonly symbol = computed(
    () =>
      amountParts('0', this.currency(), this.locale()).find(({ isSymbol }) => isSymbol)?.text ?? '',
  );
  protected readonly error = computed(() => {
    if (!this.amount().trim()) return null;
    const { error } = parseAmount(this.amount(), this.currency());
    // "0" is also how "0,50" starts, so wait until the user has finished typing.
    const unfinished = error === 'errors.finance.entry.amount_not_positive' && !this.left();
    return error && !unfinished ? error : null;
  });
}
