import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import {
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { isLanguage, Language } from '../language/language';
import { LanguageService } from '../language/language-service';

/** Placeholder that proves Ionic, translations and locale formatting. Phase 1, step 3 replaces it. */
@Component({
  imports: [
    CurrencyPipe,
    DatePipe,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonNote,
    IonSegment,
    IonSegmentButton,
    IonTitle,
    IonToolbar,
    TranslocoDirective,
  ],
  selector: 'pl-home',
  templateUrl: './home.html',
})
export class Home {
  private readonly languageService = inject(LanguageService);

  protected readonly language = this.languageService.language;
  protected readonly locale = this.languageService.locale;

  // Each language is named in itself, so users can always find their own.
  protected readonly languages: { code: Language; name: string }[] = [
    { code: 'pt', name: 'Português' },
    { code: 'en', name: 'English' },
  ];

  protected readonly sampleAmount = 1234.56;
  protected readonly sampleDate = new Date(2026, 0, 31);

  protected chooseLanguage(value: unknown): void {
    if (isLanguage(value)) {
      this.languageService.choose(value);
    }
  }
}
