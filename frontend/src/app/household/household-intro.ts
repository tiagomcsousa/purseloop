import { Component, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { homeOutline } from 'ionicons/icons';
import { Sheets } from '../ui/sheets';

/** For a user without a household. */
@Component({
  imports: [IonIcon, TranslocoDirective],
  selector: 'pl-household-intro',
  template: `
    <ng-container *transloco="let t; prefix: 'household'">
      <span><ion-icon aria-hidden="true" [icon]="homeIcon" /></span>
      <h2>{{ t('introTitle') }}</h2>
      <p>{{ t('intro') }}</p>
      <button type="button" (click)="create()">{{ t('create') }}</button>
    </ng-container>
  `,
  styleUrl: './household-intro.scss',
})
export class HouseholdIntro {
  private readonly sheets = inject(Sheets);
  protected readonly homeIcon = homeOutline;

  protected create(): void {
    void this.sheets.open('household.create', () =>
      import('./household-form').then((m) => m.HouseholdForm),
    );
  }
}
