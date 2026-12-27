import { Component, inject, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { chevronForward } from 'ionicons/icons';
import { Sheets } from '../ui/sheets';
import { HouseholdStore } from './household-store';
import { MemberList, MemberNote } from './member-list';
import { openMembers } from './open-members';

/** The members, drawn directly on the header's gradient. */
@Component({
  imports: [IonIcon, MemberList, TranslocoDirective],
  selector: 'pl-household-members',
  template: `
    <div>
      @if (store.members.error()) {
        <p *transloco="let t" role="alert">
          {{ t('household.membersFailed') }}
          <button type="button" class="retry" (click)="store.members.reload()">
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
  host: { '(document:visibilitychange)': 'reloadWhenVisible()' },
})
export class HouseholdMembers {
  readonly notes = input<ReadonlyMap<string, MemberNote[]>>();
  protected readonly store = inject(HouseholdStore);
  protected readonly openIcon = chevronForward;
  private readonly sheets = inject(Sheets);

  constructor() {
    // Someone may have joined since. Does nothing during the first load.
    this.store.members.reload();
  }

  /** The owner often comes back from the app where they shared the link. */
  protected reloadWhenVisible(): void {
    if (document.visibilityState === 'visible') this.store.members.reload();
  }

  protected open(): void {
    openMembers(this.sheets);
  }
}
