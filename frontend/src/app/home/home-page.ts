import { httpResource } from '@angular/common/http';
import { Component, computed } from '@angular/core';
import { IonButton, IonContent, IonSpinner } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { HomeHeader } from './home-header';
import { Me } from './me';

@Component({
  imports: [HomeHeader, IonButton, IonContent, IonSpinner, TranslocoDirective],
  selector: 'pl-home-page',
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  protected readonly me = httpResource<Me>(() => '/api/me');
  protected readonly space = computed(() =>
    this.me.hasValue() ? this.me.value().spaces.find(({ type }) => type === 'PERSONAL') : undefined,
  );
}
