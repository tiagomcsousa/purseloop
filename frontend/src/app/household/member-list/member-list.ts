import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, input, TemplateRef } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HouseholdStore, Member } from '../household-store';

export interface MemberNote {
  text: string;
  /** Stands out, because this member still has to pay. */
  behind: boolean;
}

/** In the colours of what is around it: the header's gradient or a sheet. */
@Component({
  imports: [NgTemplateOutlet, TranslocoDirective],
  selector: 'pl-member-list',
  template: `
    <ul *transloco="let t; prefix: 'household'" [attr.aria-label]="t('members')">
      @for (member of store.shownMembers(); track member.userId) {
        <li>
          <span class="face" aria-hidden="true">{{ initial(member.displayName) }}</span>
          <strong>{{ member.displayName }}</strong>
          @if (notes(); as notes) {
            <span class="notes">
              @for (note of notes.get(member.userId); track $index) {
                <b [class.behind]="note.behind">{{ note.text }}</b>
              }
            </span>
          } @else {
            @if (member.isMe) {
              <small>{{ t('you') }}</small>
            }
            @if (member.role === 'OWNER') {
              <small class="owner">{{ t('owner') }}</small>
            }
          }
          @if (actions(); as actions) {
            <ng-container *ngTemplateOutlet="actions; context: { $implicit: member }" />
          }
        </li>
      }
    </ul>
  `,
  styleUrl: './member-list.scss',
})
export class MemberList {
  /** By member. They take the place of the roles. */
  readonly notes = input<ReadonlyMap<string, MemberNote[]>>();
  /** Under each member. */
  readonly actions = input<TemplateRef<{ $implicit: Member & { isMe: boolean } }>>();
  protected readonly store = inject(HouseholdStore);

  protected initial(name: string): string {
    return (Array.from(name)[0] ?? '').toLocaleUpperCase();
  }
}
