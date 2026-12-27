import { Component, inject, signal } from '@angular/core';
import { IonContent, IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { add } from 'ionicons/icons';
import { EntryForms } from '../finance/entry-forms';
import { EntryList } from '../finance/entry-list';
import { PeriodPicker } from '../finance/period-picker';
import { Summary } from '../finance/summary';
import { UsualSplitNotice } from '../finance/usual-split-notice';
import { HouseholdIntro } from '../household/household-intro';
import { HouseholdStore } from '../household/household-store';
import { openMembers } from '../household/open-members';
import { CurrentSpace } from '../space/current-space';
import { LoadState } from '../ui/load-state';
import { Sheets } from '../ui/sheets';
import { HomeHeader } from './home-header';

@Component({
  imports: [
    EntryList,
    HomeHeader,
    HouseholdIntro,
    IonContent,
    IonIcon,
    LoadState,
    PeriodPicker,
    Summary,
    TranslocoDirective,
    UsualSplitNotice,
  ],
  selector: 'pl-home-page',
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  protected readonly currentSpace = inject(CurrentSpace);
  protected readonly household = inject(HouseholdStore);
  protected readonly forms = inject(EntryForms);
  protected readonly actionsVisible = signal(true);
  protected readonly addIcon = add;
  private readonly sheets = inject(Sheets);

  protected invite(): void {
    openMembers(this.sheets);
  }
}
