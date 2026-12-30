import { Component, inject, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { chevronForward } from 'ionicons/icons';
import { Sheets } from '../../ui/sheets';
import { HouseholdStore } from '../household-store';
import { MemberList, MemberNote } from '../member-list/member-list';
import { openMembers } from '../open-members';

/** The members, drawn directly on the header's gradient. */
@Component({
  imports: [IonIcon, MemberList, TranslocoDirective],
  selector: 'pl-household-members',
  template: `
    <div>
      @if (store.members.error()) {
        <p *transloco="let t" role="alert">
          {{ t('household.membersFailed') }}
          <button type="button" class="retry" (click)="store.reload()">
            {{ t('common.tryAgain') }}
          </button>
        </p>
      } @else {
        <pl-member-list [notes]="notes()" />
      }
      <button *transloco="let t; prefix: 'household'" type="button" class="open" (click)="open()">
        {{ t(store.isOwner() ? 'membersAndInvitations' : 'members') }}
        <ion-icon aria-hidden="true" [icon]="openIcon" />
      </button>
    </div>
  `,
  styleUrl: './household-members.scss',
})
export class HouseholdMembers {
  readonly notes = input<ReadonlyMap<string, MemberNote[]>>();
  protected readonly store = inject(HouseholdStore);
  protected readonly openIcon = chevronForward;
  private readonly sheets = inject(Sheets);

  constructor() {
    // Someone may have joined or left since. Does nothing during the first load.
    this.store.reload();
  }

  protected open(): void {
    openMembers(this.sheets);
  }
}
