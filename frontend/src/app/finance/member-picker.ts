import { Component, computed, inject, input, model } from '@angular/core';
import { HouseholdStore } from '../household/household-store';
import { Avatar } from '../ui/avatar';

/** Chooses one member of the household. */
@Component({
  imports: [Avatar],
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
    </div>
  `,
  styleUrl: './member-picker.scss',
})
export class MemberPicker {
  readonly label = input.required<string>();
  readonly chosen = model.required<string>();
  /** Someone who cannot be chosen. */
  readonly without = input<string>();
  private readonly household = inject(HouseholdStore);
  protected readonly members = computed(() =>
    this.household.shownMembers().filter(({ userId }) => userId !== this.without()),
  );
}
