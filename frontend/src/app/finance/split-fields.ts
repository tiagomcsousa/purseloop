import { Component, computed, inject, input, model } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { checkmark } from 'ionicons/icons';
import { HouseholdStore } from '../household/household-store';
import { LanguageService } from '../language/language-service';
import { Avatar } from '../ui/avatar';
import { LoadState } from '../ui/load-state';
import { formatAmount, splitEqually } from './amount';

/** Who paid a household expense, and between whom it is split. */
@Component({
  imports: [Avatar, IonIcon, LoadState, TranslocoDirective],
  selector: 'pl-split-fields',
  templateUrl: './split-fields.html',
  styleUrl: './split-fields.scss',
})
export class SplitFields {
  /** Missing while it is not valid. */
  readonly amount = input.required<string | undefined>();
  readonly currency = input.required<string>();
  readonly payerId = model.required<string>();
  /** In the order they joined. */
  readonly memberIds = input.required<string[]>();
  readonly toggled = model.required<ReadonlySet<string>>();
  protected readonly household = inject(HouseholdStore);
  protected readonly tick = checkmark;
  private readonly locale = inject(LanguageService).locale;

  private readonly shares = computed(() => {
    const ids = this.memberIds();
    if (!ids.length) return null;
    const { share, withRest } = splitEqually(this.amount() ?? '0', this.currency(), ids.length);
    const takesRest = ids.includes(this.payerId()) ? this.payerId() : ids[0];
    return new Map(ids.map((id) => [id, id === takesRest ? withRest : share]));
  });

  protected isIn(id: string): boolean {
    return this.memberIds().includes(id);
  }

  protected shareOf(id: string): string {
    return formatAmount(this.shares()?.get(id) ?? '0', this.currency(), this.locale());
  }

  protected toggle(id: string): void {
    this.toggled.update((all) => {
      const next = new Set(all);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
}
