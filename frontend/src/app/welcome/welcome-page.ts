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
import { PendingInvitation } from '../invitation/pending-invitation';
import { LANGUAGE_NAMES } from '../language/language';
import { LanguageService } from '../language/language-service';

@Component({
  imports: [IonButton, IonContent, IonIcon, TranslocoDirective],
  selector: 'pl-welcome-page',
  templateUrl: './welcome-page.html',
  styleUrl: './welcome-page.scss',
})
export class WelcomePage {
  protected readonly auth = inject(AuthService);
  protected readonly invitation = inject(PendingInvitation).secret;
  protected readonly invitationIcon = homeOutline;
  protected readonly languages = inject(LanguageService);
  protected readonly otherLanguage = computed(() =>
    this.languages.language() === 'en' ? 'pt' : 'en',
  );
  protected readonly languageNames = LANGUAGE_NAMES;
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
