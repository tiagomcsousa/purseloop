import { Component, computed, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Space } from '../space/me';

/** The members, drawn directly on the header's gradient. Nobody else can join yet, so that is only the user. */
@Component({
  imports: [TranslocoDirective],
  selector: 'pl-household-members',
  template: `
    <ul *transloco="let t; prefix: 'household'" [attr.aria-label]="t('members')">
      <li>
        <span class="face" aria-hidden="true">{{ initial() }}</span>
        <strong>{{ household().displayName }}</strong>
        <small>{{ t('you') }}</small>
      </li>
    </ul>
  `,
  styleUrl: './household-members.scss',
})
export class HouseholdMembers {
  readonly household = input.required<Space>();
  protected readonly initial = computed(() =>
    (Array.from(this.household().displayName ?? '')[0] ?? '').toLocaleUpperCase(),
  );
}
