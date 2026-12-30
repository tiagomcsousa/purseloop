import { Component, computed, inject, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { OpenEntryForms } from '../../finance/entries/open-entry-forms';
import { isBehind } from '../../finance/settling/settling';
import { SettlingStore } from '../../finance/settling/settling-store';
import { Sheets } from '../../ui/sheets';

/** Why a member cannot leave yet: what they still have to settle, and the way to do it. */
@Component({
  imports: [TranslocoDirective],
  selector: 'pl-unsettled',
  template: `
    <ng-container *transloco="let t; prefix: 'household.settling'">
      <p>{{ reason() }}</p>
      @for (each of amounts(); track each.currency) {
        <strong>{{ t(each.behind ? 'toPay' : 'ahead', { amount: each.amount }) }}</strong>
      }
      <button type="button" (click)="settle()">{{ t('settleUp') }}</button>
    </ng-container>
  `,
  styleUrl: './unsettled.scss',
  host: { role: 'alert' },
})
export class Unsettled {
  readonly reason = input.required<string>();
  readonly memberId = input.required<string>();
  private readonly settling = inject(SettlingStore);
  private readonly sheets = inject(Sheets);
  private readonly forms = inject(OpenEntryForms);

  protected readonly amounts = computed(() =>
    this.settling.positionsOf(this.memberId()).map((position) => ({
      currency: position.currency,
      behind: isBehind(position),
      amount: this.settling.amountOf({
        ...position,
        amount: position.amount.replace('-', ''),
      }),
    })),
  );

  protected async settle(): Promise<void> {
    await this.sheets.close();
    this.forms.settle();
  }
}
