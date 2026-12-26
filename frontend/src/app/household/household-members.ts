import { Component, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { chevronForward } from 'ionicons/icons';
import { Sheets } from '../ui/sheets';
import { HouseholdStore } from './household-store';
import { MemberList } from './member-list';
import { openMembers } from './open-members';

/** The members, drawn directly on the header's gradient. */
@Component({
  imports: [IonIcon, MemberList, TranslocoDirective],
  selector: 'pl-household-members',
  template: `
    <div>
      <pl-member-list />
      <button *transloco="let t; prefix: 'household'" type="button" (click)="open()">
        {{ t(store.isOwner() ? 'membersAndInvitations' : 'members') }}
        <ion-icon aria-hidden="true" [icon]="openIcon" />
      </button>
    </div>
  `,
  styleUrl: './household-members.scss',
})
export class HouseholdMembers {
  protected readonly store = inject(HouseholdStore);
  protected readonly openIcon = chevronForward;
  private readonly sheets = inject(Sheets);

  constructor() {
    // Someone may have joined since. Does nothing during the first load.
    this.store.members.reload();
  }

  protected open(): void {
    openMembers(this.sheets);
  }
}
