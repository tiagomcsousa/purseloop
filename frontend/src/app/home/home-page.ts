import { afterRenderEffect, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { IonContent, IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { add } from 'ionicons/icons';
import { EntryForms } from '../finance/entry-forms';
import { EntryList } from '../finance/entry-list';
import { HouseholdIntro } from '../household/household-intro';
import { HouseholdStore } from '../household/household-store';
import { openMembers } from '../household/open-members';
import { CurrentSpace } from '../space/current-space';
import { LoadState } from '../ui/load-state';
import { Sheets } from '../ui/sheets';
import { HomeHeader } from './home-header';
import { Section } from './section';

@Component({
  imports: [
    EntryList,
    HomeHeader,
    HouseholdIntro,
    IonContent,
    IonIcon,
    LoadState,
    TranslocoDirective,
  ],
  selector: 'pl-home-page',
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  protected readonly currentSpace = inject(CurrentSpace);
  protected readonly household = inject(HouseholdStore);
  protected readonly section = inject(Section);
  protected readonly forms = inject(EntryForms);
  protected readonly actionsVisible = signal(true);
  protected readonly addIcon = add;
  private readonly sheets = inject(Sheets);
  private readonly empty = viewChild<ElementRef<HTMLElement>>('empty');

  constructor() {
    afterRenderEffect(() => {
      const empty = this.empty()?.nativeElement;
      if (!empty || this.sheets.isOpen()) return;
      // The button that opened the form is gone when the household was created.
      if (document.activeElement === document.body) empty.focus();
    });
  }

  protected invite(): void {
    openMembers(this.sheets);
  }
}
