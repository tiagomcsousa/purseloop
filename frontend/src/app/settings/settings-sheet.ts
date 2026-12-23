import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { cash, chevronForward, globe, lockClosed, logOutOutline } from 'ionicons/icons';
import { AuthService } from '../auth/auth-service';
import { currencyName, currencyOptions } from '../finance/currency';
import { errorKey } from '../finance/error-message';
import { LANGUAGE_NAMES, LANGUAGES } from '../language/language';
import { LanguageService } from '../language/language-service';
import { CurrentSpace } from '../space/current-space';
import { Avatar } from '../ui/avatar';
import { SheetHeader } from '../ui/sheet-header';
import { Toasts } from '../ui/toasts';
import { CurrencyList } from './currency-list';

@Component({
  imports: [Avatar, CurrencyList, IonIcon, NgTemplateOutlet, SheetHeader, TranslocoDirective],
  selector: 'pl-settings-sheet',
  templateUrl: './settings-sheet.html',
  styleUrl: './settings-sheet.scss',
  host: { class: 'ion-content-scroll-host' },
})
export class SettingsSheet {
  protected readonly auth = inject(AuthService);
  protected readonly languages = inject(LanguageService);
  protected readonly languageCodes = LANGUAGES;
  protected readonly languageNames = LANGUAGE_NAMES;
  protected readonly space = inject(CurrentSpace);
  private readonly newCurrency = signal<string | null>(null);
  protected readonly currency = computed(() => this.newCurrency() ?? this.space.defaultCurrency());
  protected readonly currencies = currencyOptions(() => [this.currency()]);
  protected readonly currencyName = currencyName;
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly currencyRow = viewChild<ElementRef<HTMLElement>>('currencyRow');
  protected readonly choosingCurrency = signal(false);
  protected readonly privateIcon = lockClosed;
  protected readonly currencyIcon = cash;
  protected readonly openIcon = chevronForward;
  protected readonly languageIcon = globe;
  protected readonly signOutIcon = logOutOutline;

  protected closeCurrencies(): void {
    this.choosingCurrency.set(false);
    afterNextRender(() => this.currencyRow()?.nativeElement.focus(), { injector: this.injector });
  }

  /** One request at a time, because the user can choose again before the answer comes. */
  protected async chooseCurrency(code: string): Promise<void> {
    this.closeCurrencies();
    const saving = this.newCurrency() !== null;
    this.newCurrency.set(code);
    if (saving) return;
    try {
      while (this.currency() !== this.space.defaultCurrency()) {
        await this.space.changeDefaultCurrency(this.currency());
      }
    } catch (error) {
      void this.toasts.show(this.transloco.translate(errorKey(error)));
    } finally {
      this.newCurrency.set(null);
    }
  }
}
