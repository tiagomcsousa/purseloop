import { Component, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { globeOutline, logOutOutline } from 'ionicons/icons';
import { AuthService } from '../auth/auth-service';
import { isLanguage, LANGUAGE_NAMES, LANGUAGES } from '../language/language';
import { LanguageService } from '../language/language-service';
import { Avatar } from '../ui/avatar';
import { SheetHeader } from '../ui/sheet-header';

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
  protected readonly globeIcon = globeOutline;
  protected readonly signOutIcon = logOutOutline;

  protected chooseLanguage(value: string): void {
    if (isLanguage(value)) this.languages.choose(value);
  }
}
