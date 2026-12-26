import { Component, inject, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import {
  add,
  arrowDown,
  downloadOutline,
  lockClosed,
  pricetags,
  settingsOutline,
} from 'ionicons/icons';
import { EntryForms } from '../finance/entry-forms';
import { PeriodPicker } from '../finance/period-picker';
import { Summary } from '../finance/summary';
import { CurrentSpace } from '../space/current-space';
import { RoundButton } from '../ui/round-button';
import { Sheets } from '../ui/sheets';
import { Visibility } from '../ui/visibility';

@Component({
  imports: [IonIcon, PeriodPicker, RoundButton, Summary, TranslocoDirective, Visibility],
  selector: 'pl-home-header',
  templateUrl: './home-header.html',
  styleUrl: './home-header.scss',
})
export class HomeHeader {
  readonly actionsVisible = output<boolean>();
  protected readonly forms = inject(EntryForms);
  protected readonly space = inject(CurrentSpace).space;
  protected readonly lockIcon = lockClosed;
  protected readonly settingsIcon = settingsOutline;
  protected readonly expenseIcon = add;
  protected readonly incomeIcon = arrowDown;
  protected readonly categoriesIcon = pricetags;
  protected readonly exportIcon = downloadOutline;
  private readonly sheets = inject(Sheets);

  protected openSettings(): void {
    void this.sheets.open('settings.title', () =>
      import('../settings/settings-sheet').then((m) => m.SettingsSheet),
    );
  }

  protected openCategories(): void {
    void this.sheets.open('categories.title', () =>
      import('../finance/categories-sheet').then((m) => m.CategoriesSheet),
    );
  }

  protected openExport(): void {
    void this.sheets.open('export.title', () =>
      import('../finance/export-sheet').then((m) => m.ExportSheet),
    );
  }
}
