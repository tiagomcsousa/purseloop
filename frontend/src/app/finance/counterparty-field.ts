import { Component, input, model } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { EntryKind } from './category';

@Component({
  imports: [TranslocoDirective],
  selector: 'pl-counterparty-field',
  template: `
    <input
      *transloco="let t; prefix: 'entries.counterparty'"
      class="pl-field"
      maxlength="100"
      autocomplete="off"
      [placeholder]="t(kind() + '_HINT')"
      [attr.aria-label]="t(kind())"
      [value]="counterparty()"
      (input)="counterparty.set($any($event.target).value)"
    />
  `,
})
export class CounterpartyField {
  readonly kind = input.required<EntryKind>();
  readonly counterparty = model.required<string>();
}
