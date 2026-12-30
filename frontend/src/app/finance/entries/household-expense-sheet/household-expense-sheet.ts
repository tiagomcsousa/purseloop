import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { CurrentSpace } from '../../../space/current-space';
import { LoadState } from '../../../ui/load-state/load-state';
import { SheetHeader } from '../../../ui/sheet-header/sheet-header';
import { Entry } from '../entry';
import { EntryForm } from '../entry-form/entry-form';
import { EntryStore } from '../entry-store';
import { errorKey } from '../../../ui/error-message';
import { HOUSEHOLD_SIDE } from '../household-side';
import { LockedRecord } from '../locked-record/locked-record';

/** Opens the expense of a share from the personal space, which only knows the share. */
@Component({
  imports: [EntryForm, LoadState, LockedRecord, SheetHeader, TranslocoDirective],
  selector: 'pl-household-expense-sheet',
  template: `
    <ng-container *transloco="let t">
      @if (expense.hasValue()) {
        @if (expense.value().locked) {
          <pl-locked-record [record]="expense.value()" />
        } @else {
          <pl-entry-form [entry]="expense.value()" />
        }
      } @else {
        <div class="pl-hero">
          <pl-sheet-header [title]="t('household.expense.title')" />
        </div>
        <pl-load-state [resource]="expense" [failure]="t(failure())" />
      }
    </ng-container>
  `,
  styleUrl: './household-expense-sheet.scss',
  providers: HOUSEHOLD_SIDE,
  host: { class: 'ion-content-scroll-host' },
})
export class HouseholdExpenseSheet {
  readonly entryId = input.required<string>();
  private readonly currentSpace = inject(CurrentSpace);
  protected readonly expense = httpResource<Entry>(() =>
    this.currentSpace.url(`/entries/${this.entryId()}`),
  );
  protected readonly failure = computed(() => errorKey(this.expense.error(), 'entries.loadFailed'));

  constructor() {
    const entries = inject(EntryStore);
    effect(() => {
      // Another member may have deleted it a moment ago.
      if (this.failure() === 'errors.finance.entry.not_found') entries.refresh();
    });
  }
}
