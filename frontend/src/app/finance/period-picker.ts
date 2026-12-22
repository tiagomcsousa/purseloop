import { Component, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { chevronBack, chevronForward } from 'ionicons/icons';
import { SelectedPeriod } from './selected-period';

@Component({
  imports: [IonIcon, TranslocoDirective],
  selector: 'pl-period-picker',
  template: `
    <ng-container *transloco="let t; prefix: 'period'">
      <button type="button" [attr.aria-label]="t('previousMonth')" (click)="period.step(-1)">
        <ion-icon aria-hidden="true" [icon]="backIcon" />
      </button>
      <h2 aria-live="polite">{{ period.title() }}</h2>
      <button type="button" [attr.aria-label]="t('nextMonth')" (click)="period.step(1)">
        <ion-icon aria-hidden="true" [icon]="forwardIcon" />
      </button>
    </ng-container>
  `,
  styleUrl: './period-picker.scss',
})
export class PeriodPicker {
  protected readonly period = inject(SelectedPeriod);
  protected readonly backIcon = chevronBack;
  protected readonly forwardIcon = chevronForward;
}
