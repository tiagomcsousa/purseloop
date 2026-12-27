import { inject, Injectable } from '@angular/core';
import { Sheets } from '../ui/sheets';
import { EntryKind } from './category';
import { Entry } from './entry';
import { Transfer } from './settling';

@Injectable({ providedIn: 'root' })
export class EntryForms {
  private readonly sheets = inject(Sheets);

  edit(entry: Entry): void {
    void this.sheets.open('entries.edit', () => import('./entry-form').then((m) => m.EntryForm), {
      inputs: { entry },
      sidePanel: true,
    });
  }

  /** Records a transfer, or changes the given one. */
  settle(transfer?: Transfer): void {
    void this.sheets.open(
      transfer ? 'household.transfer.title' : 'household.settling.settleUp',
      () => import('./settle-sheet').then((m) => m.SettleSheet),
      { inputs: { transfer }, sidePanel: true },
    );
  }

  add(startKind: EntryKind): void {
    void this.sheets.open('entries.add', () => import('./entry-form').then((m) => m.EntryForm), {
      inputs: { startKind },
      sidePanel: true,
    });
  }
}
