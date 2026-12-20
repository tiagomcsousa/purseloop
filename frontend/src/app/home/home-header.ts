import { Component, inject, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { add, arrowDown, lockClosedOutline, pricetags } from 'ionicons/icons';
import { AuthService } from '../auth/auth-service';
import { EntryForms } from '../finance/entry-forms';
import { PeriodPicker } from '../finance/period-picker';
import { Summary } from '../finance/summary';
import { CurrentSpace } from '../space/current-space';
import { Avatar } from '../ui/avatar';
import { RoundButton } from '../ui/round-button';
import { Sheets } from '../ui/sheets';
import { Visibility } from '../ui/visibility';

@Component({
  imports: [Avatar, IonIcon, PeriodPicker, RoundButton, Summary, TranslocoDirective, Visibility],
  selector: 'pl-home-header',
  templateUrl: './home-header.html',
  styleUrl: './home-header.scss',
})
export class HomeHeader {
  readonly actionsVisible = output<boolean>();
  protected readonly forms = inject(EntryForms);
  protected readonly space = inject(CurrentSpace).space;
  protected readonly auth = inject(AuthService);
  protected readonly lockIcon = lockClosedOutline;
  protected readonly expenseIcon = add;
  protected readonly incomeIcon = arrowDown;
  protected readonly categoriesIcon = pricetags;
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
}
