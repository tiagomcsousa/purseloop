import { Component, input } from '@angular/core';
import { IonSpinner } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';

/** The main button of a form. It keeps the focus while it saves, so it is not disabled then. */
@Component({
  imports: [IonSpinner, TranslocoDirective],
  selector: 'pl-save-button',
  template: `
    <ng-container *transloco="let t">
      <button
        class="save"
        type="submit"
        [disabled]="disabled() && !busy()"
        [attr.aria-disabled]="busy() || null"
      >
        @if (busy()) {
          <ion-spinner aria-hidden="true" />
          {{ t('common.saving') }}
        } @else {
          {{ label() }}
        }
      </button>
      <span aria-live="polite">{{ busy() ? t('common.saving') : '' }}</span>
    </ng-container>
  `,
  styleUrl: './save-button.scss',
})
export class SaveButton {
  readonly label = input.required<string>();
  readonly disabled = input(false);
  readonly busy = input(false);
}
