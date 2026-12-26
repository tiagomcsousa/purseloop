import { Component, inject } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HouseholdStore } from './household-store';

/** In the colours of what is around it: the header's gradient or a sheet. */
@Component({
  imports: [TranslocoDirective],
  selector: 'pl-member-list',
  template: `
    <ul *transloco="let t; prefix: 'household'" [attr.aria-label]="t('members')">
      @for (member of store.shownMembers(); track member.userId) {
        <li>
          <span class="face" aria-hidden="true">{{ initial(member.displayName) }}</span>
          <strong>{{ member.displayName }}</strong>
          @if (member.isMe) {
            <small>{{ t('you') }}</small>
          }
          @if (member.role === 'OWNER') {
            <small class="owner">{{ t('owner') }}</small>
          }
        </li>
      }
    </ul>
  `,
  styleUrl: './member-list.scss',
})
export class MemberList {
  protected readonly store = inject(HouseholdStore);

  protected initial(name: string): string {
    return (Array.from(name)[0] ?? '').toLocaleUpperCase();
  }
}
