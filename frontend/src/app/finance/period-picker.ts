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
      <div class="step">
        <button
          type="button"
          [attr.aria-label]="t('previous.' + period.unit())"
          (click)="period.step(-1)"
        >
          <ion-icon aria-hidden="true" [icon]="backIcon" />
        </button>
        <h2 aria-live="polite">{{ period.title() }}</h2>
        <button
          type="button"
          [attr.aria-label]="t('next.' + period.unit())"
          (click)="period.step(1)"
        >
          <ion-icon aria-hidden="true" [icon]="forwardIcon" />
        </button>
      </div>
      <div class="units" role="radiogroup" [attr.aria-label]="t('show')">
        @for (unit of units; track unit) {
          <label>
            <input
              type="radio"
              name="period-unit"
              [checked]="period.unit() === unit"
              (change)="period.unit.set(unit)"
            />
            <span>{{ t(unit) }}</span>
          </label>
        }
      </div>
    </ng-container>
  `,
  styleUrl: './period-picker.scss',
})
export class PeriodPicker {
  protected readonly period = inject(SelectedPeriod);
  protected readonly units = ['month', 'year'] as const;
  protected readonly backIcon = chevronBack;
  protected readonly forwardIcon = chevronForward;
}
