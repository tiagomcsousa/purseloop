import { afterNextRender, Component, ElementRef, inject, input, output } from '@angular/core';
import { IonSpinner } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';

let count = 0;

/** Asks before something that cannot be undone, in the place of the button that started it. */
@Component({
  imports: [IonSpinner, TranslocoDirective],
  selector: 'pl-confirmation',
  template: `
    <p [id]="questionId">{{ question() }}</p>
    <div class="pl-line">
      <button *transloco="let t" type="button" [disabled]="busy()" (click)="cancelled.emit()">
        {{ keep() || t('common.cancel') }}
      </button>
      <button type="button" class="danger" [disabled]="busy()" (click)="confirmed.emit()">
        @if (busy()) {
          <ion-spinner aria-hidden="true" />
        }
        {{ action() }}
      </button>
    </div>
  `,
  styleUrl: './confirmation.scss',
  host: { role: 'group', tabindex: '-1', '[attr.aria-labelledby]': 'questionId' },
})
export class Confirmation {
  readonly question = input.required<string>();
  readonly action = input.required<string>();
  /** The button that changes nothing, when "Cancel" could mean either. */
  readonly keep = input('');
  readonly busy = input(false);
  readonly confirmed = output();
  readonly cancelled = output();

  /** More than one can be open. */
  protected readonly questionId = `pl-question-${++count}`;

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    afterNextRender(() => host.focus());
  }
}
