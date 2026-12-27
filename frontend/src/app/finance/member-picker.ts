import { Component, computed, inject, input, model } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { card } from 'ionicons/icons';
import { HouseholdStore } from '../household/household-store';
import { Avatar } from '../ui/avatar';

@Component({
  imports: [Avatar, TranslocoDirective],
  selector: 'pl-member-picker',
  template: `
    <h3 aria-hidden="true">{{ label() }}</h3>
    <div class="people" role="group" [attr.aria-label]="label()">
      @for (member of members(); track member.userId) {
        <button
          type="button"
          [attr.aria-pressed]="chosen() === member.userId"
          (click)="chosen.set(member.userId)"
        >
          <pl-avatar [name]="member.displayName" />
          <span>{{ member.displayName }}</span>
        </button>
      }
      @if (offersAccount() && without() !== null) {
        <button
          *transloco="let t"
          type="button"
          [attr.aria-pressed]="chosen() === null"
          (click)="chosen.set(null)"
        >
          <pl-avatar [name]="null" [icon]="accountIcon" />
          <span>{{ t('household.sharedAccount.title') }}</span>
        </button>
      }
    </div>
  `,
  styleUrl: './member-picker.scss',
})
export class MemberPicker {
  readonly label = input.required<string>();
  /** Nobody is the shared account. */
  readonly chosen = model.required<string | null>();
  /** Someone who cannot be chosen, or nobody for the shared account. */
  readonly without = input<string | null>();
  readonly offersAccount = input(false);
  protected readonly accountIcon = card;
  private readonly household = inject(HouseholdStore);
  protected readonly members = computed(() =>
    this.household.shownMembers().filter(({ userId }) => userId !== this.without()),
  );
}
