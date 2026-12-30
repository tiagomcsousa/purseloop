import { Component, computed, inject, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { checkmark } from 'ionicons/icons';
import { HouseholdStore } from '../../../household/household-store';
import { LanguageService } from '../../../language/language-service';
import { Avatar } from '../../../ui/avatar/avatar';
import { currencySymbolIn, formatAmount, formatPercentage } from '../../amounts/amount';
import { SplitMethod } from '../../entries/entry';
import { SplitDraft } from '../split-draft';

@Component({
  imports: [Avatar, IonIcon, TranslocoDirective],
  selector: 'pl-split-editor',
  templateUrl: './split-editor.html',
  styleUrl: './split-editor.scss',
})
export class SplitEditor {
  readonly draft = input.required<SplitDraft>();
  /** Without one there are no amounts, only who is in the split and percentages. */
  readonly currency = input<string>();
  protected readonly household = inject(HouseholdStore);
  protected readonly tick = checkmark;
  private readonly locale = inject(LanguageService).locale;

  protected readonly methods = computed<SplitMethod[]>(() =>
    this.currency() ? ['EQUAL', 'EXACT', 'PERCENTAGE'] : ['EQUAL', 'PERCENTAGE'],
  );
  protected readonly unit = computed(() =>
    this.draft().method() === 'PERCENTAGE'
      ? '%'
      : currencySymbolIn(this.currency()!, this.locale()),
  );
  protected readonly left = computed(() => {
    const left = this.draft().left();
    if (!left) return null;
    const value = left.replace('-', '');
    return {
      key: left.startsWith('-') ? 'tooMuch' : 'left',
      amount:
        this.draft().method() === 'PERCENTAGE'
          ? formatPercentage(value, this.locale())
          : formatAmount(value, this.currency()!, this.locale()),
    };
  });

  protected isIn(id: string): boolean {
    return this.draft().equalMemberIds().includes(id);
  }

  protected shareOf(id: string): string {
    const currency = this.currency();
    if (!currency) return '';
    return formatAmount(this.draft().shares().get(id) ?? '0', currency, this.locale());
  }
}
