import { Component, inject, signal } from '@angular/core';
import { IonContent, IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { add } from 'ionicons/icons';
import { EntryForms } from '../finance/entry-forms';
import { EntryList } from '../finance/entry-list';
import { CurrentSpace } from '../space/current-space';
import { LoadState } from '../ui/load-state';
import { HomeHeader } from './home-header';

@Component({
  imports: [EntryList, HomeHeader, IonContent, IonIcon, LoadState, TranslocoDirective],
  selector: 'pl-home-page',
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  protected readonly currentSpace = inject(CurrentSpace);
  protected readonly forms = inject(EntryForms);
  protected readonly actionsVisible = signal(true);
  protected readonly addIcon = add;
}
