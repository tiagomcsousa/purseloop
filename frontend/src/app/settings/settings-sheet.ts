import { Component, computed, inject, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { cashOutline, globeOutline, logOutOutline } from 'ionicons/icons';
import { AuthService } from '../auth/auth-service';
import { currencyName, currencyOptions } from '../finance/currency';
import { errorKey } from '../finance/error-message';
import { isLanguage, LANGUAGE_NAMES, LANGUAGES } from '../language/language';
import { LanguageService } from '../language/language-service';
import { CurrentSpace } from '../space/current-space';
import { Avatar } from '../ui/avatar';
import { SheetHeader } from '../ui/sheet-header';
import { Toasts } from '../ui/toasts';

@Component({
  imports: [Avatar, IonIcon, SheetHeader, TranslocoDirective],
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
  protected readonly currencyIcon = cashOutline;
  protected readonly globeIcon = globeOutline;
  protected readonly signOutIcon = logOutOutline;

  protected chooseLanguage(value: string): void {
    if (isLanguage(value)) this.languages.choose(value);
  }

  /** One request at a time, because arrow keys can change a select faster than the answers come. */
  protected async chooseCurrency(select: HTMLSelectElement): Promise<void> {
    const saving = this.newCurrency() !== null;
    this.newCurrency.set(select.value);
    if (saving) return;
    try {
      while (this.currency() !== this.space.defaultCurrency()) {
        await this.space.changeDefaultCurrency(this.currency());
      }
    } catch (error) {
      // Angular does not touch the field if the value went back before it could draw the new one.
      select.value = this.space.defaultCurrency();
      void this.toasts.show(this.transloco.translate(errorKey(error)));
    } finally {
      this.newCurrency.set(null);
    }
  }
}
