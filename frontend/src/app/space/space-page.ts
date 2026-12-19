import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { lockClosedOutline } from 'ionicons/icons';
import { AuthService } from '../auth/auth-service';
import { Me } from './me';

@Component({
  imports: [
    IonButton,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonSpinner,
    IonTitle,
    IonToolbar,
    TranslocoDirective,
  ],
  selector: 'pl-space-page',
  templateUrl: './space-page.html',
  styleUrl: './space-page.scss',
})
export class SpacePage {
  protected readonly auth = inject(AuthService);
  protected readonly lockIcon = lockClosedOutline;
  protected readonly me = httpResource<Me>(() => '/api/me');
  protected readonly personalSpace = computed(() =>
    this.me.hasValue() ? this.me.value().spaces.find(({ type }) => type === 'PERSONAL') : undefined,
  );
}
