import { Component, computed, inject } from '@angular/core';
import { IonButton, IonContent, IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import {
  airplaneOutline,
  cartOutline,
  globeOutline,
  homeOutline,
  restaurantOutline,
  timeOutline,
  walletOutline,
} from 'ionicons/icons';
import { AuthService } from '../auth/auth-service';
import { Language } from '../language/language';
import { LanguageService } from '../language/language-service';

// Each language is named in itself, so users can always find their own.
const OTHER_LANGUAGE: Record<Language, { code: Language; name: string }> = {
  en: { code: 'pt', name: 'Português' },
  pt: { code: 'en', name: 'English' },
};

@Component({
  imports: [IonButton, IonContent, IonIcon, TranslocoDirective],
  selector: 'pl-welcome-page',
  templateUrl: './welcome-page.html',
  styleUrl: './welcome-page.scss',
})
export class WelcomePage {
  protected readonly auth = inject(AuthService);
  protected readonly languages = inject(LanguageService);
  protected readonly otherLanguage = computed(() => OTHER_LANGUAGE[this.languages.language()]);
  protected readonly globeIcon = globeOutline;
  protected readonly noticeIcon = timeOutline;
  protected readonly orbitIcons = [
    homeOutline,
    cartOutline,
    walletOutline,
    restaurantOutline,
    airplaneOutline,
  ];
}
