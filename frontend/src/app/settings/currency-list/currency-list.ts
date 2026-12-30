import { afterNextRender, Component, inject, input, output, viewChild } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { checkmark } from 'ionicons/icons';
import { currencyName, currencySymbol } from '../../finance/amounts/currency';
import { LanguageService } from '../../language/language-service';
import { SheetHeader } from '../../ui/sheet-header/sheet-header';

@Component({
  imports: [IonIcon, SheetHeader, TranslocoDirective],
  selector: 'pl-currency-list',
  templateUrl: './currency-list.html',
  styleUrl: './currency-list.scss',
})
export class CurrencyList {
  readonly codes = input.required<string[]>();
  readonly selected = input.required<string>();
  readonly picked = output<string>();
  readonly cancelled = output();

  protected readonly locale = inject(LanguageService).locale;
  private readonly header = viewChild(SheetHeader);
  protected readonly currencyName = currencyName;
  protected readonly currencySymbol = currencySymbol;
  protected readonly selectedIcon = checkmark;

  constructor() {
    afterNextRender(() => this.header()?.focusTitle());
  }
}
