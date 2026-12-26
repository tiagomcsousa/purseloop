import { afterNextRender, Component, ElementRef, inject, input, output } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';

/** Asks before something that cannot be undone, in the place of the button that started it. */
@Component({
  imports: [TranslocoDirective],
  selector: 'pl-confirmation',
  template: `
    <p id="pl-confirmation-question">{{ question() }}</p>
    <div class="pl-line">
      <button *transloco="let t" type="button" [disabled]="busy()" (click)="cancelled.emit()">
        {{ keep() || t('common.cancel') }}
      </button>
      <button type="button" class="danger" [disabled]="busy()" (click)="confirmed.emit()">
        {{ action() }}
      </button>
    </div>
  `,
  styleUrl: './confirmation.scss',
  host: { role: 'group', tabindex: '-1', 'aria-labelledby': 'pl-confirmation-question' },
})
export class Confirmation {
  readonly question = input.required<string>();
  readonly action = input.required<string>();
  /** The button that changes nothing, when "Cancel" could mean either. */
  readonly keep = input('');
  readonly busy = input(false);
  readonly confirmed = output();
  readonly cancelled = output();

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    afterNextRender(() => host.focus());
  }
}
