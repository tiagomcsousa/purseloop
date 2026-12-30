import { inject, Injectable } from '@angular/core';
import { Sheets } from '../../ui/sheets';
import { EntryKind } from '../categories/category';
import { Entry, isTransfer, OwnShare } from './entry';
import { Transfer } from '../settling/settling';

@Injectable({ providedIn: 'root' })
export class OpenEntryForms {
  private readonly sheets = inject(Sheets);

  edit(entry: Entry): void {
    if (entry.locked) return this.showLocked(entry);
    void this.sheets.open(
      'entries.edit',
      () => import('./entry-form/entry-form').then((m) => m.EntryForm),
      {
        inputs: { entry },
        sidePanel: true,
      },
    );
  }

  editShared({ entryId }: OwnShare): void {
    void this.sheets.open(
      'entries.edit',
      () =>
        import('./household-expense-sheet/household-expense-sheet').then(
          (m) => m.HouseholdExpenseSheet,
        ),
      { inputs: { entryId }, sidePanel: true, ofHousehold: true },
    );
  }

  settle(transfer?: Transfer): void {
    if (transfer?.locked) return this.showLocked(transfer);
    void this.sheets.open(
      transfer ? 'household.transfer.title' : 'household.settling.settleUp',
      () => import('../settling/settle-sheet/settle-sheet').then((m) => m.SettleSheet),
      { inputs: { transfer }, sidePanel: true, ofHousehold: true },
    );
  }

  private showLocked(record: Entry | Transfer): void {
    void this.sheets.open(
      isTransfer(record) ? 'household.transfer.title' : 'household.expense.title',
      () => import('./locked-record/locked-record').then((m) => m.LockedRecord),
      { inputs: { record }, sidePanel: true, ofHousehold: true },
    );
  }

  add(startKind: EntryKind): void {
    void this.sheets.open(
      'entries.add',
      () => import('./entry-form/entry-form').then((m) => m.EntryForm),
      {
        inputs: { startKind },
        sidePanel: true,
      },
    );
  }
}
