import { inject, Injectable } from '@angular/core';
import { Sheets } from '../ui/sheets';
import { EntryKind } from './category';

/** Opens the entry form from anywhere. */
@Injectable({ providedIn: 'root' })
export class EntryForms {
  private readonly sheets = inject(Sheets);

  add(startKind: EntryKind): void {
    void this.sheets.open('entries.add', () => import('./entry-form').then((m) => m.EntryForm), {
      inputs: { startKind },
      sidePanel: true,
    });
  }
}
