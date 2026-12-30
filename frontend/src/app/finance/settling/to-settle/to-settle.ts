import { Component, computed, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { checkmarkCircle } from 'ionicons/icons';
import { HouseholdMembers } from '../../../household/household-members/household-members';
import { MemberNote } from '../../../household/member-list/member-list';
import { LoadState } from '../../../ui/load-state/load-state';
import { isAhead, isBehind } from '../settling';
import { SettlingStore } from '../settling-store';

/** Who still has to pay, then each member. Drawn directly on the header's gradient. */
@Component({
  imports: [HouseholdMembers, IonIcon, LoadState, TranslocoDirective],
  selector: 'pl-to-settle',
  templateUrl: './to-settle.html',
  styleUrl: './to-settle.scss',
})
export class ToSettle {
  protected readonly store = inject(SettlingStore);
  protected readonly doneIcon = checkmarkCircle;
  protected readonly headlines = computed(() => this.store.headlines(this.store.value() ?? []));

  constructor() {
    // Others may have changed something since. Does nothing during the first load.
    this.store.resource.reload();
  }

  /** The position of each member in every currency with something left, or nothing when all are settled. */
  protected notes(
    t: (key: string, params?: object) => string,
  ): ReadonlyMap<string, MemberNote[]> | undefined {
    const all = this.store.value();
    if (!all?.length) return undefined;
    const notes = new Map<string, MemberNote[]>();
    for (const { currency, positions } of all) {
      for (const position of positions) {
        const behind = isBehind(position);
        if (!behind && !isAhead(position)) continue;
        const amount = this.store.amountOf({ amount: position.amount.replace('-', ''), currency });
        const text = t(`household.settling.${behind ? 'toPay' : 'ahead'}`, { amount });
        notes.set(position.memberId, [...(notes.get(position.memberId) ?? []), { text, behind }]);
      }
    }
    for (const { memberId } of all[0].positions) {
      if (!notes.has(memberId)) {
        notes.set(memberId, [{ text: t('household.settling.settled'), behind: false }]);
      }
    }
    return notes;
  }
}
