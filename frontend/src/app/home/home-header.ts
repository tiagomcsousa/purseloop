import { Component, computed, inject, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import {
  add,
  arrowDown,
  downloadOutline,
  pricetags,
  settingsOutline,
  swapHorizontal,
} from 'ionicons/icons';
import { EntryForms } from '../finance/entry-forms';
import { PeriodPicker } from '../finance/period-picker';
import { SettlingStore } from '../finance/settling-store';
import { SharedAccountStore } from '../finance/shared-account-store';
import { Summary } from '../finance/summary';
import { ToSettle } from '../finance/to-settle';
import { HouseholdStore } from '../household/household-store';
import { CurrentSpace } from '../space/current-space';
import { RoundButton } from '../ui/round-button';
import { Sheets } from '../ui/sheets';
import { Visibility } from '../ui/visibility';
import { SectionSwitch } from './section-switch';

@Component({
  imports: [
    IonIcon,
    PeriodPicker,
    RoundButton,
    SectionSwitch,
    Summary,
    ToSettle,
    TranslocoDirective,
    Visibility,
  ],
  selector: 'pl-home-header',
  templateUrl: './home-header.html',
  styleUrl: './home-header.scss',
})
export class HomeHeader {
  readonly actionsVisible = output<boolean>();
  protected readonly forms = inject(EntryForms);
  private readonly currentSpace = inject(CurrentSpace);
  protected readonly space = this.currentSpace.space;
  protected readonly household = this.currentSpace.household;
  protected readonly isHousehold = this.currentSpace.isHousehold;
  protected readonly shown = this.currentSpace.shown;
  protected readonly settling = inject(SettlingStore);
  private readonly members = inject(HouseholdStore).shownMembers;
  private readonly sharedAccount = inject(SharedAccountStore);
  /** A transfer needs two people, or the shared account. */
  protected readonly canSettle = computed(
    () => this.isHousehold() && (this.members().length > 1 || this.sharedAccount.isOn()),
  );
  protected readonly settingsIcon = settingsOutline;
  protected readonly expenseIcon = add;
  protected readonly incomeIcon = arrowDown;
  protected readonly categoriesIcon = pricetags;
  protected readonly settleIcon = swapHorizontal;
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
